from dataclasses import dataclass
from http import HTTPStatus
import logging
from typing import Any, Mapping, Optional, TypedDict, cast

import boto3
from botocore import exceptions
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient

from shared.error import PreconditionError, ResourceNotFoundError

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


@dataclass
class User:

    id: str
    _auth_token: Optional[str]
    email: str
    email_verified: bool
    name: Optional[str] = None
    _user_pool: Optional[UserPool] = None
    _spoofer: bool = False
    spoofed: bool = False

    @property
    def read_only(self):
        return self._user_pool is None

    @property
    def user_pool(self):
        return self._user_pool

    @property
    def unprefixed_id(self):
        return self.id[1:]

    def can_spoof(self):
        return self._spoofer

    @classmethod
    def from_id(cls, id: str):
        return cls(id, "", "", False)

    def update_attributes(self, attributes: dict[str, str]):
        if not self._auth_token:
            raise PreconditionError("Cannot update attributes of a spoofed user.")
        pool = self._validate_has_pool()
        return pool.update_user_attributes(self._auth_token, attributes)

    def update_password(self, previous_password: str, new_password: str):
        if not self._auth_token:
            raise PreconditionError("Cannot update the password of a spoofed user.")
        pool = self._validate_has_pool()
        return pool.update_user_password(
            self._auth_token, previous_password, new_password
        )

    def _validate_has_pool(self):
        if self.read_only:
            raise PreconditionError(
                "Cannot update attributes on a read-only user instance"
            )
        return cast(UserPool, self._user_pool)  # Hacky but is what it is


def get_authorized_user(cookies: Mapping[str, str], user_pool_id: str):
    if not (auth_token := cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")

    pool = UserPool(user_pool_id)
    user_info = pool.get_user_info(auth_token)
    return _build_user(cookies, pool, user_info, False)


def get_spoofed_user(pool: UserPool, spoofed_email_address: str):
    user_info = pool.get_user_info_via_username(spoofed_email_address)
    return _build_user({}, pool, user_info, True)


def _build_user(
    cookies: Mapping[str, str],
    pool: UserPool,
    flattened_attributes: KnownUserAttributes,
    spoofed: bool,
):
    try:
        authorized_user = User(
            "u" + flattened_attributes["sub"],
            cookies.get("auth"),
            flattened_attributes["email"],
            flattened_attributes.get("email_verified") == "true",
            flattened_attributes.get("name"),
            pool,
            flattened_attributes.get(SPOOFER_ATTRIBUTE_NAME, "false") == "true",
            spoofed=spoofed,
        )
    except KeyError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Failed to resolve attributes for the current user",
        )

    return authorized_user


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
