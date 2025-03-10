from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
import json
import logging
from typing import TYPE_CHECKING, Any, Final, ReadOnly, TypedDict, cast

import boto3
from botocore import exceptions
from mypy_boto3_cognito_idp.type_defs import (
    AdminGetUserResponseTypeDef,
    AttributeTypeTypeDef,
    GetUserResponseTypeDef,
    UserTypeTypeDef,
)

from shared.error import InvalidInputError, PreconditionError, RateLimitError

if TYPE_CHECKING:
    from mypy_boto3_cognito_idp import CognitoIdentityProviderClient


ADMIN_ATTRIBUTE_NAME: Final = "custom:admin"
USER_ID_ATTRIBUTE_NAME: Final = "custom:uid"
SPOOFER_ATTRIBUTE_NAME: Final = "custom:spoofer"


class _KnownUserAttributesBase(
    TypedDict(
        "_DifficultAttributeNames",
        {
            "custom:admin": ReadOnly[str],
            "custom:spoofer": ReadOnly[str],
            "custom:uid": ReadOnly[str],
        },
    ),
    total=False,
):
    name: ReadOnly[str]
    email_verified: ReadOnly[str]
    identities: ReadOnly[str]


class KnownUserAttributes(_KnownUserAttributesBase):
    email: ReadOnly[str]
    sub: ReadOnly[str]


logger: Final = logging.getLogger(__name__)


class HighLevelCognitoClient:
    def __init__(
        self,
        pool_id: str,
    ):
        self._client: CognitoIdentityProviderClient = boto3.client("cognito-idp")
        self._pool_id = pool_id

    def delete_user(self, username: str, unique_user_id: str):
        self._client.admin_delete_user(UserPoolId=self._pool_id, Username=username)

    def disable_user(self, username: str):
        self._client.admin_disable_user(UserPoolId=self._pool_id, Username=username)

    def enable_user(self, username: str):
        self._client.admin_enable_user(UserPoolId=self._pool_id, Username=username)

    def update_user_attributes(self, auth_token: str, attributes: dict[str, str]):
        return self._client.update_user_attributes(
            AccessToken=auth_token,
            UserAttributes=prepare_attributes_for_insertion(attributes, auth_token),
        )

    # This should not be used for a new use case. It's only here because the only way
    # to verify an email address is via the AdminUpdateUserAttributes operation.
    # UpdateUserAttributes fails with the error: "Cannot modify the non-mutable attribute email_verified"
    def update_user_attributes_via_username(
        self, username: str, attributes: dict[str, str]
    ):
        return self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=username,
            UserAttributes=prepare_attributes_for_insertion(attributes, username),
        )

    def get_user_with_email_address(self, email_address: str):
        email_address = email_address.strip().lower()
        response = self._client.list_users(
            UserPoolId=self._pool_id, Filter=f'email = "{email_address}"'
        )
        users = response["Users"]
        if len(users) > 1:
            logger.warning(
                "User with email address [%s] has more than one account", email_address
            )
        if len(users) == 0:
            return None
        return users[0]

    def get_user_login_type(self, user: UserTypeTypeDef):
        flattened_attributes: dict[str, Any] = {
            item["Name"]: item.get("Value", "") for item in user.get("Attributes", [])
        }
        identities = flattened_attributes.get("identities", "")
        if not identities or len(identities) == 0 or identities == "[]":
            return "native"
        identities_list = json.loads(identities)
        return identities_list[0]["providerName"]

    def link_social_account(self, email_address: str, provider_username: str):
        provider_name, provider_user_id = provider_username.split("_")
        provider_name = provider_name.capitalize()
        self._client.admin_link_provider_for_user(
            UserPoolId=self._pool_id,
            DestinationUser={
                "ProviderName": "Cognito",
                "ProviderAttributeValue": email_address,
            },
            SourceUser={
                "ProviderName": provider_name,
                "ProviderAttributeName": "Cognito_Subject",
                "ProviderAttributeValue": provider_user_id,
            },
        )

    def update_user_password(
        self, auth_token: str, previous_password: str, new_password: str
    ):
        with self._handle_password_change_exceptions(
            old_password_is_empty=previous_password == "",
            password_is_empty=new_password == "",
        ):
            return self._client.change_password(
                PreviousPassword=previous_password,
                ProposedPassword=new_password,
                AccessToken=auth_token,
            )

    @contextmanager
    def _handle_password_change_exceptions(
        self, *, old_password_is_empty: bool, password_is_empty: bool
    ):
        try:
            yield
        except (
            self._client.exceptions.InvalidPasswordException,
            exceptions.ParamValidationError,
        ):
            if old_password_is_empty and password_is_empty:
                error_message = "Old password and new password cannot be empty"
                raise InvalidInputError(error_message)
            elif old_password_is_empty:
                error_message = "Old password cannot be empty"
                raise InvalidInputError(error_message)
            elif password_is_empty:
                error_message = "Password cannot be empty"
                raise InvalidInputError(error_message)
            error_message = "Password too simple"
            raise InvalidInputError(error_message)
        except self._client.exceptions.NotAuthorizedException:
            error_message = "Old password is incorrect"
            raise InvalidInputError(error_message)
        except self._client.exceptions.LimitExceededException:
            error_message = (
                "Too many password change requests in too short a period of time"
            )
            raise RateLimitError(
                error_message,
            )
        except Exception:
            logger.exception(
                "An unhandled error occurred while updating a user's password"
            )
            raise

    def update_user_password_via_username(self, username: str, new_password: str):
        with self._handle_password_change_exceptions(
            old_password_is_empty=False, password_is_empty=new_password == ""
        ):
            return self._client.admin_set_user_password(
                UserPoolId=self._pool_id,
                Username=username,
                Password=new_password,
                Permanent=True,
            )

    def force_verify_email(self, username: str):
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=username,
            UserAttributes=make_long_form_attributes({"email_verified": "true"}),
        )

    def get_user(self, auth_token: str):
        user_attributes = self._get_user_attributes(auth_token)
        if user_attributes is None:
            return None
        return self._make_user(user_attributes)

    def get_user_via_username(self, username: str):
        user_attributes = self._get_user_attributes_via_username(username)
        if user_attributes is None:
            return None
        return self._make_user(user_attributes)

    def _make_user(self, flattened_attributes: KnownUserAttributes):
        try:
            return User(
                id=flattened_attributes[USER_ID_ATTRIBUTE_NAME],
                sub=flattened_attributes["sub"],
                email=flattened_attributes["email"],
                cognito_email_verified=flattened_attributes.get("email_verified")
                == "true",
                provider=_get_provider(flattened_attributes),
                name=flattened_attributes.get("name"),
                admin=flattened_attributes.get(ADMIN_ATTRIBUTE_NAME, "false") == "true",
                spoofer=flattened_attributes.get(SPOOFER_ATTRIBUTE_NAME, "false")
                == "true",
            )
        except KeyError:
            # If the UID isn't assigned by the time the application is loaded, it ends up here...
            error_message = "Failed to resolve attributes for the current user"
            raise PreconditionError(
                error_message,
            )

    def _get_user_attributes(self, auth_token: str) -> KnownUserAttributes | None:
        return self._handle_get_attributes(
            lambda: self._client.get_user(AccessToken=auth_token)
        )

    def _get_user_attributes_via_username(
        self, sub_or_username: str
    ) -> KnownUserAttributes | None:
        return self._handle_get_attributes(
            lambda: self._client.admin_get_user(
                UserPoolId=self._pool_id, Username=sub_or_username
            )
        )

    def _handle_get_attributes(
        self,
        cb: Callable[[], AdminGetUserResponseTypeDef | GetUserResponseTypeDef],
    ):
        try:
            response = cb()
        except self._client.exceptions.UserNotFoundException:
            return None
        except self._client.exceptions.NotAuthorizedException:
            raise UserNotAuthorizedError
        except self._client.exceptions.TooManyRequestsException:
            raise UserRateLimitedError
        except Exception:
            logger.exception("Failed to lookup user")
            raise
        attributes = response["UserAttributes"]
        return _make_short_form_attributes(attributes)

    def is_email_available(self, username: str):
        response = self._client.list_users(
            UserPoolId=self._pool_id, Limit=1, Filter=f'email = "{username}"'
        )
        return len(response["Users"]) == 0

    def does_user_exist(self, username: str):
        try:
            self._client.admin_get_user(UserPoolId=self._pool_id, Username=username)
        except self._client.exceptions.UserNotFoundException:
            return False
        return True


def make_long_form_attributes(
    normal_dict: dict[str, str]
) -> list[AttributeTypeTypeDef]:
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]


def prepare_attributes_for_insertion(attributes: dict[str, str], accessor: str):
    sanitized_attributes = _sanitize_attributes(attributes, accessor)
    return make_long_form_attributes(sanitized_attributes)


@dataclass(frozen=True)
class User:
    id: str
    sub: str
    email: str
    cognito_email_verified: bool
    provider: str
    name: str | None = None
    admin: bool = False
    spoofer: bool = False

    def can_spoof(self):
        return self.spoofer


def _get_provider(flattened_attributes: KnownUserAttributes):
    identities = flattened_attributes.get("identities", "")
    if not identities or len(identities) == 0 or identities == "[]":
        return "native"
    identities_list = json.loads(identities)
    return identities_list[0]["providerName"]


def _make_short_form_attributes(long_form_attributes: list[AttributeTypeTypeDef]):
    return cast(
        KnownUserAttributes,
        {item["Name"]: item.get("Value", "") for item in long_form_attributes},
    )


def _sanitize_attributes(attributes: dict[str, str], accessor: str):
    new_attributes = dict(attributes)
    try:
        del new_attributes[SPOOFER_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set spoofer', accessor
        )
    try:
        del new_attributes[USER_ID_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set uid', accessor
        )
    try:
        del new_attributes[ADMIN_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set spoofer', accessor
        )
    return new_attributes


class UserPoolError(Exception):
    pass


class UserNotAuthorizedError(UserPoolError):
    pass


class UserRateLimitedError(UserPoolError):
    pass
