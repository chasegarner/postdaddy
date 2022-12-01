import abc
from http import HTTPStatus
import json
import logging
from typing import Any, Mapping, Optional, TypedDict, cast

import boto3
from botocore import exceptions
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient

from shared.error import (
    PreconditionError,
    ResourceNotFoundError,
)

# TODO: user has no business importing from the routing library
from shared.routing import ErrorResponse


logger = logging.getLogger(__name__)

SPOOFER_ATTRIBUTE_NAME = "custom:spoofer"


class _KnownUserAttributesBase(
    TypedDict(
        "_DifficultAttributeNames",
        {"custom:spoofer": str},
    ),
    total=False,
):
    name: str
    email_verified: str
    identities: str


class KnownUserAttributes(_KnownUserAttributesBase):
    email: str
    sub: str


class UserPool:
    def __init__(self, user_pool_id: str):
        self._client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
        self._user_pool_id = user_pool_id

    def update_user_attributes(self, auth_token: str, attributes: dict[str, str]):
        _sanitize_attributes(attributes, auth_token)
        converted_attributes: Any = _to_long_form_dict(attributes)
        return self._client.update_user_attributes(
            AccessToken=auth_token, UserAttributes=converted_attributes
        )

    def update_user_attributes_via_username(
        self, email_address: str, attributes: dict[str, str]
    ):
        _sanitize_attributes(attributes, email_address)
        converted_attributes: Any = _to_long_form_dict(attributes)
        self._client.admin_update_user_attributes(
            UserPoolId=self._user_pool_id,
            Username=email_address,
            UserAttributes=converted_attributes,
        )

    def update_user_password(
        self, auth_token: str, previous_password: str, new_password: str
    ):
        try:
            return self._client.change_password(
                PreviousPassword=previous_password,
                ProposedPassword=new_password,
                AccessToken=auth_token,
            )
        except (
            self._client.exceptions.InvalidPasswordException,
            exceptions.ParamValidationError,
        ):
            # TODO: ParamValidationError can also mean fields are missing
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Password too simple")
        except self._client.exceptions.NotAuthorizedException:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Old password is incorrect")
        except self._client.exceptions.LimitExceededException:
            raise ErrorResponse(
                HTTPStatus.TOO_MANY_REQUESTS,
                "Too many password change requests in too short a period of time",
            )
        except Exception:
            logger.exception(
                "An unhandled error occurred while updating a user's password"
            )
            raise
            # raise ErrorResponse(
            #     HTTPStatus.BAD_REQUEST, f"Another error with the password: {e}"
            # )

    def change_user_password(self, email_address: str, new_password: str):
        # TODO: Add some of the error handling as in update_user_password
        self._client.admin_set_user_password(
            UserPoolId=self._user_pool_id,
            Username=email_address,
            Password=new_password,
            Permanent=True,
        )

    def get_user_info(self, auth_token: str) -> KnownUserAttributes:
        try:
            response = self._client.get_user(AccessToken=auth_token)
        except Exception as e:
            logger.exception("Failed to lookup user")
            raise e
        attributes = response["UserAttributes"]
        return cast(
            KnownUserAttributes,
            {item["Name"]: item.get("Value", "") for item in attributes},
        )

    def get_user_info_via_username(
        self, sub_or_email_address: str
    ) -> KnownUserAttributes:
        try:
            response = self._client.admin_get_user(
                UserPoolId=self._user_pool_id, Username=sub_or_email_address
            )
        except self._client.exceptions.UserNotFoundException:
            raise ResourceNotFoundError("User does not exist")
        except Exception as e:
            logger.exception("Failed to lookup user")
            raise e
        attributes = response["UserAttributes"]
        return cast(
            KnownUserAttributes,
            {item["Name"]: item.get("Value", "") for item in attributes},
        )

    def is_email_available(self, email_address: str):
        response = self._client.list_users(
            UserPoolId=self._user_pool_id, Limit=1, Filter=f'email = "{email_address}"'
        )
        return len(response["Users"]) == 0

    def does_user_exist(self, email_address: str):
        try:
            self._client.admin_get_user(
                UserPoolId=self._user_pool_id, Username=email_address
            )
        except self._client.exceptions.UserNotFoundException:
            return False
        return True


class BaseUser(metaclass=abc.ABCMeta):
    id: str


class StaticUser(BaseUser):
    def __init__(self, id: str):
        self.id = id


class User(BaseUser, metaclass=abc.ABCMeta):

    email: str
    email_verified: bool
    name: Optional[str]

    @abc.abstractproperty
    def auth_token(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def spoofed(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def can_spoof(self) -> bool:
        raise NotImplementedError


class AuthenticatedUser(User):
    def __init__(
        self,
        *,
        id: str,
        auth_token: str,
        email: str,
        email_verified: bool,
        provider: str,
        name: Optional[str] = None,
        spoofer: bool = False,
    ):
        self.id = id
        self._auth_token = auth_token
        self.email = email
        self.email_verified = email_verified
        self.provider = provider
        self.name = name
        self._spoofer = spoofer

    @property
    def auth_token(self):
        return self._auth_token

    @property
    def spoofed(self):
        return False

    def can_spoof(self):
        return self._spoofer


class SpoofedUser(User):
    def __init__(
        self,
        *,
        id: str,
        email: str,
        email_verified: bool,
        provider: str,
        name: Optional[str] = None,
    ):
        self.id = id
        self.email = email
        self.email_verified = email_verified
        self.provider = provider
        self.name = name

    @property
    def auth_token(self):
        raise PreconditionError("Cannot access the auth token for a spoofer user")

    @property
    def spoofed(self):
        return True

    def can_spoof(self):
        return False


def get_authorized_user(cookies: Mapping[str, str], user_pool: UserPool):
    if not (auth_token := cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")

    flattened_attributes = user_pool.get_user_info(auth_token)

    try:
        return AuthenticatedUser(
            id="u" + flattened_attributes["sub"],
            auth_token=auth_token,
            email=flattened_attributes["email"],
            email_verified=flattened_attributes.get("email_verified") == "true",
            provider=_get_provider(flattened_attributes),
            name=flattened_attributes.get("name"),
            spoofer=flattened_attributes.get(SPOOFER_ATTRIBUTE_NAME, "false") == "true",
        )
    except KeyError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Failed to resolve attributes for the current user",
        )


def get_spoofed_user(pool: UserPool, spoofed_email_address: str):
    flattened_attributes = pool.get_user_info_via_username(spoofed_email_address)

    try:
        return SpoofedUser(
            id="u" + flattened_attributes["sub"],
            email=flattened_attributes["email"],
            email_verified=flattened_attributes.get("email_verified") == "true",
            provider=_get_provider(flattened_attributes),
            name=flattened_attributes.get("name"),
        )
    except KeyError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Failed to resolve attributes for the current user",
        )


def _get_provider(flattened_attributes: KnownUserAttributes):
    identities = flattened_attributes.get("identities", "")
    if not identities or len(identities) == 0 or identities == "[]":
        return "native"
    identities_list = json.loads(identities)
    return identities_list[0]["providerName"]


def _to_long_form_dict(normal_dict: dict[str, str]):
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]


def _sanitize_attributes(attributes: dict[str, str], accessor: str):
    try:
        del attributes[SPOOFER_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set spoofer', accessor
        )
