from collections.abc import Mapping
from typing import Any, TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields, validate

from shared.error import ValidationError


class _CheckResetValidityRequest(TypedDict):
    code: str


class _PasswordUpdateRequest(TypedDict):
    new_password: str
    code: str


class _CheckResetValiditySchema(Schema):
    code = fields.String(
        required=True,
        allow_none=False,
    )


class _PasswordUpdateSchema(_CheckResetValiditySchema):
    new_password = fields.String(
        required=True, allow_none=False, validate=validate.Length(min=8)
    )


def validate_check_reset_validity_request(query_params: Mapping[str, str]):
    try:
        validated_body = cast(
            _CheckResetValidityRequest, _CheckResetValiditySchema().load(query_params)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body


def validate_reset_password_request(body: dict[str, Any]):
    try:
        validated_body = cast(
            _PasswordUpdateRequest, _PasswordUpdateSchema().load(body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore

    return validated_body
