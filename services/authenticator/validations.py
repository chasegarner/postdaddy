from typing import Any, ReadOnly, TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields, validate

from shared.error import ValidationError


class _PasswordUpdateRequest(TypedDict):
    new_password: ReadOnly[str]
    code: ReadOnly[str]


class _CheckResetValiditySchema(Schema):
    code = fields.String(
        required=True,
        allow_none=False,
    )


class _PasswordUpdateSchema(_CheckResetValiditySchema):
    new_password = fields.String(
        required=True, allow_none=False, validate=validate.Length(min=8)
    )


def validate_reset_password_request(body: dict[str, Any]):
    try:
        validated_body = cast(
            _PasswordUpdateRequest, _PasswordUpdateSchema().load(body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)

    return validated_body
