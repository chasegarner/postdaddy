from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
import logging
from typing import Any, Final, ReadOnly, TypedDict, cast

from marshmallow import (
    EXCLUDE,
    Schema,
    ValidationError as MValidationError,
    fields,
    validate,
)

from shared.error import ValidationError
from shared.routing import Cookie

SECONDS_IN_A_MONTH: Final = 2_628_288


logger: Final = logging.getLogger(__name__)


class _EmailSchema(Schema):
    username = fields.Email(
        required=True,
        allow_none=False,
    )


class _SignUpSchema(_EmailSchema):
    password = fields.String(
        required=True, allow_none=False, validate=validate.Length(min=8)
    )


class _SignInSchema(_EmailSchema):
    password = fields.String(required=True, allow_none=False)


@dataclass(frozen=True)
class Credentials:
    username: str
    password: str

    @classmethod
    def from_signup(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(
                dict[str, str], _SignUpSchema(unknown=EXCLUDE).load(body)
            )
        except MValidationError as e:
            logger.exception("Failed to parse credentials")
            raise ValidationError(e.messages)
        return cls(
            validated_data["username"].strip().lower(), validated_data["password"]
        )

    @classmethod
    def from_sign_in(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(dict[str, str], _SignInSchema().load(body))
        except MValidationError as e:
            raise ValidationError(e.messages)
        return cls(
            validated_data["username"].strip().lower(), validated_data["password"]
        )

    @classmethod
    def from_password_reset(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(dict[str, str], _EmailSchema().load(body))
        except MValidationError as e:
            raise ValidationError(e.messages)
        return cls(validated_data["username"].strip().lower(), "")


@dataclass(frozen=True)
class Tokens:
    auth: str
    refresh: str

    def is_auth_expired(self):
        pass

    def as_cookies(self, domain: str, *, expire: bool):
        max_age = 0 if expire else SECONDS_IN_A_MONTH
        return {
            "auth": Cookie(self.auth, domain, http_only=True, max_age=max_age),
            "refresh": Cookie(self.refresh, domain, http_only=True, max_age=max_age),
        }

    @classmethod
    def empty(cls):
        return cls("", "")

    @classmethod
    def from_dict(cls, cookies: Mapping[str, str]):
        try:
            return cls(cookies["auth"], cookies["refresh"])
        except KeyError:
            raise ValueError


class ErrorCodes(StrEnum):
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    PASSWORD_TOO_SIMPLE = "PASSWORD_TOO_SIMPLE"  # noqa: S105
    BAD_OR_MISSING_CREDENTIALS = "BAD_OR_MISSING_CREDENTIALS"
    USERNAME_TAKEN = "USERNAME_TAKEN"
    OTHER_BAD_INPUT = "OTHER_BAD_INPUT"
    SYSTEM_ERROR = "SYSTEM_ERROR"
    UNSUPPORTED = "UNSUPPORTED"
    PASSWORD_RESET_NOT_FOUND = "PASSWORD_RESET_NOT_FOUND"  # noqa: S105
    SOCIAL_LOGIN_ERROR = "SOCIAL_LOGIN_ERROR"
    USER_BANNED = "USER_BANNED"
    TEMPORARY_SIGN_UP_ERROR = "TEMPORARY_SIGN_UP_ERROR"
    NEW_SIGN_UPS_DISABLED = "NEW_SIGN_UPS_DISABLED"
    SIGN_INS_DISABLED = "SIGN_INS_DISABLED"


class LinkageRequest(TypedDict):
    user_pool_id: ReadOnly[str]
    email_address: ReadOnly[str]
    federated_username: ReadOnly[str]
    token: ReadOnly[str]


class TemporaryTokenRow(TypedDict):
    auth_id: ReadOnly[str]
    auth: ReadOnly[str]
    refresh: ReadOnly[str]
    ttl: ReadOnly[int]
