from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
import json
import logging
from typing import Any, Literal, TypedDict, cast

import boto3
from botocore import exceptions
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_cognito_idp.type_defs import (
    AdminGetUserResponseTypeDef,
    AttributeTypeTypeDef,
    GetUserResponseTypeDef,
)

from shared.dynamo import DynamoAdapter, DynamoKey
from shared.error import InvalidInputError, PreconditionError, RateLimitError

ADMIN_ATTRIBUTE_NAME = "custom:admin"
USER_ID_ATTRIBUTE_NAME = "custom:uid"
SPOOFER_ATTRIBUTE_NAME = "custom:spoofer"

logger = logging.getLogger(__name__)


class _KnownUserAttributesBase(
    TypedDict(
        "_DifficultAttributeNames",
        {"custom:admin": str, "custom:spoofer": str, "custom:uid": str},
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
        return self._client.update_user_attributes(
            AccessToken=auth_token,
            UserAttributes=_prepare_attributes_for_insertion(attributes, auth_token),
        )

    # This should not be used for a new use case. It's only here because the only way
    # to verify an email address is via the AdminUpdateUserAttributes operation.
    # UpdateUserAttributes fails with the error: "Cannot modify the non-mutable attribute email_verified"
    def update_user_attributes_via_username(
        self, username: str, attributes: dict[str, str]
    ):
        return self._client.admin_update_user_attributes(
            UserPoolId=self._user_pool_id,
            Username=username,
            UserAttributes=_prepare_attributes_for_insertion(attributes, username),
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

    def update_user_password_via_username(self, username: str, new_password: str):
        with self._handle_password_change_exceptions(
            old_password_is_empty=False, password_is_empty=new_password == ""
        ):
            return self._client.admin_set_user_password(
                UserPoolId=self._user_pool_id,
                Username=username,
                Password=new_password,
                Permanent=True,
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
                raise InvalidInputError("Old password and new password cannot be empty")
            elif old_password_is_empty:
                raise InvalidInputError("Old password cannot be empty")
            elif password_is_empty:
                raise InvalidInputError("Password cannot be empty")
            raise InvalidInputError("Password too simple")
        except self._client.exceptions.NotAuthorizedException:
            raise InvalidInputError("Old password is incorrect")
        except self._client.exceptions.LimitExceededException:
            raise RateLimitError(
                "Too many password change requests in too short a period of time",
            )
        except Exception:
            logger.exception(
                "An unhandled error occurred while updating a user's password"
            )
            raise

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
            raise PreconditionError(
                "Failed to resolve attributes for the current user",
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
                UserPoolId=self._user_pool_id, Username=sub_or_username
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
            UserPoolId=self._user_pool_id, Limit=1, Filter=f'email = "{username}"'
        )
        return len(response["Users"]) == 0

    def does_user_exist(self, username: str):
        try:
            self._client.admin_get_user(
                UserPoolId=self._user_pool_id, Username=username
            )
        except self._client.exceptions.UserNotFoundException:
            return False
        return True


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

    def is_federated(self):
        return self.provider != "native"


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


def _prepare_attributes_for_insertion(attributes: dict[str, str], accessor: str):
    sanitized_attributes = _sanitize_attributes(attributes, accessor)
    return _make_long_form_attributes(sanitized_attributes)


def _make_long_form_attributes(
    normal_dict: dict[str, str]
) -> list[AttributeTypeTypeDef]:
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]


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


class UserRecord(TypedDict):
    id: str
    sk: Literal["user"]
    email: str
    verified: bool
    name: str


class UserManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._adapter = table_adapter

    def add_user(
        self, user_id: str, *, name: str, email_address: str, email_verified: bool
    ):
        new_user: UserRecord = {
            "id": user_id,
            "sk": "user",
            "email": email_address,
            "verified": email_verified,
            "name": name,
        }
        self._adapter.write(new_user)

    def delete_user(self, user_id: str):
        self._adapter.delete(
            _make_user_record_partition_key(user_id), _make_user_record_sort_key()
        )

    def is_email_verified(self, user_id: str):
        user = self._get_user(user_id)
        if not user:
            raise UserDoesNotExistError(user_id)
        return user["verified"]

    def _get_user(self, user_id: str):
        user = self._adapter.read(
            _make_user_record_partition_key(user_id), _make_user_record_sort_key()
        )
        return cast(UserRecord | None, user)

    def update_name(self, user_id: str, name: str):
        self._adapter.update(
            _make_user_record_partition_key(user_id),
            _make_user_record_sort_key(),
            {"name": name},
            strict_update=True,
        )

    def update_email_address(self, user_id: str, email_address: str, *, verified: bool):
        self._adapter.update(
            _make_user_record_partition_key(user_id),
            _make_user_record_sort_key(),
            {"email": email_address, "verified": verified},
            strict_update=True,
        )

    def mark_email_as_verified(self, user_id: str):
        self._adapter.update(
            _make_user_record_partition_key(user_id),
            _make_user_record_sort_key(),
            {"verified": True},
            strict_update=True,
        )


def _make_user_record_partition_key(user_id: str) -> DynamoKey:
    return {"name": "id", "value": user_id}


def _make_user_record_sort_key() -> DynamoKey:
    return {"name": "sk", "value": "user"}


class UserDoesNotExistError(Exception):
    def __init__(self, user_id: str, *args: Any, **kwargs: Any):
        super().__init__(f"User with id {user_id} does not exist", *args, **kwargs)
        self.user_id = user_id


class UserPoolError(Exception):
    pass


class UserNotAuthorizedError(UserPoolError):
    pass


class UserRateLimitedError(UserPoolError):
    pass
