from typing import TypedDict, cast
from marshmallow import fields, Schema, ValidationError as MValidationError, validate

from shared.error import ValidationError
from shared.routing import RequestContext


class _CreateTeamRequest(TypedDict):
    name: str
    description: str


class _UpdateTeamRequest(_CreateTeamRequest):
    team_id: str


class _CreateTeamSchema(Schema):
    name = fields.String(required=True, validate=validate.Length(min=4, max=100))
    description = fields.String(required=True, validate=validate.Length(max=255))


class _UpdateTeamSchema(_CreateTeamSchema):
    team_id = fields.String(required=True)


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
