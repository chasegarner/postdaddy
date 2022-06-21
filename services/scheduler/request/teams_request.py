from typing import TypedDict, cast
from marshmallow import fields, Schema, ValidationError as MValidationError, validate

from shared.error import ValidationError
from shared.routing import RequestContext


class _CreateTeamRequest(TypedDict):
    name: str
    description: str


class _DeleteTeamRequest(TypedDict):
    team_id: str


class _UpdateTeamRequest(_CreateTeamRequest, _DeleteTeamRequest):
    pass


class _CreateTeamSchema(Schema):
    name = fields.String(required=True, validate=validate.Length(min=4, max=100))
    description = fields.String(required=True, validate=validate.Length(max=255))


class _DeleteTeamSchema(Schema):
    team_id = fields.String(required=True)


class _UpdateTeamSchema(_CreateTeamSchema, _DeleteTeamSchema):
    pass


def validate_create_team_request(context: RequestContext):
    try:
        return cast(
            _CreateTeamRequest,
            _CreateTeamSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_update_team_request(context: RequestContext):
    try:
        return cast(
            _UpdateTeamRequest,
            _UpdateTeamSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_delete_team_request(context: RequestContext):
    try:
        return cast(
            _DeleteTeamRequest,
            _DeleteTeamSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore
