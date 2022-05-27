from dataclasses import dataclass
from enum import Enum
from typing import Any, Mapping, Optional, cast

from marshmallow import (
    fields,
    Schema,
    ValidationError as MValidationError,
    validate,
)

from shared.error import ValidationError


SECONDS_IN_A_MONTH = 2_628_288


class _EmailSchema(Schema):
    username = fields.Email(
        required=True,
        allow_none=False,
    )


class _SignUpSchema(_EmailSchema):
    password = fields.String(
        required=True, allow_none=False, validate=validate.Length(min=14)
    )


class _SignInSchema(_EmailSchema):
    password = fields.String(required=True, allow_none=False)


@dataclass
class Credentials:
    username: str
    password: str

    @classmethod
    def from_signup(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(dict[str, str], _SignUpSchema().load(body))
        except MValidationError as e:
            raise ValidationError(e.messages)  # type: ignore
        return cls(validated_data["username"], validated_data["password"])

    @classmethod
    def from_sign_in(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(dict[str, str], _SignInSchema().load(body))
        except MValidationError as e:
            raise ValidationError(e.messages)  # type: ignore
        return cls(validated_data["username"], validated_data["password"])

    @classmethod
    def from_password_reset(cls, body: Mapping[str, Any]):
        try:
            validated_data = cast(dict[str, str], _EmailSchema().load(body))
        except MValidationError as e:
            raise ValidationError(e.messages)  # type: ignore
        return cls(validated_data["username"], "")


@dataclass
class Tokens:
    auth: str
    refresh: str

    def is_auth_expired(self):
        pass

    def as_cookies(self, domain: str, expire: bool):
        max_age = 0 if expire else SECONDS_IN_A_MONTH
        return {
            "auth": Cookie(self.auth, domain, True, max_age),
            "refresh": Cookie(self.refresh, domain, True, max_age),
        }

    @classmethod
    def empty(cls):
        return cls("", "")

    @classmethod
    def from_dict(cls, cookies: dict[str, str]):
        try:
            return cls(cookies["auth"], cookies["refresh"])
        except KeyError:
            raise ValueError


class ErrorCodes(str, Enum):
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    PASSWORD_TOO_SIMPLE = "PASSWORD_TOO_SIMPLE"
    BAD_OR_MISSING_CREDENTIALS = "BAD_OR_MISSING_CREDENTIALS"
    MISSING_TOKENS = "MISSING_TOKENS"
    USERNAME_TAKEN = "USERNAME_TAKEN"
    OTHER_BAD_INPUT = "OTHER_BAD_INPUT"
    USER_NOT_PERMITTED = "USER_NOT_PERMITTED"


@dataclass
class Cookie:
    # SameSite and Secure are hardcoded since variation is not required for this use case.
    value: str
    domain: str
    http_only: bool = True
    max_age: Optional[int] = SECONDS_IN_A_MONTH
    path: Optional[str] = None

    def as_string(self, cookie_name: str):
        http_only = "HttpOnly;" if self.http_only else ""
        max_age = f"Max-Age={self.max_age};" if self.max_age is not None else ""
        path = f"Path={self.path};" if self.path is not None else ""
        return f"{cookie_name}={self.value};{http_only}SameSite=Lax;{max_age}Secure;{path}Domain={self.domain};"
