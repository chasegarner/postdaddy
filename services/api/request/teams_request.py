from enum import Enum
from typing import TypedDict, cast

from marshmallow import Schema, ValidationError as MValidationError, fields, validate

from shared.error import ValidationError
from shared.routing import RequestContext


class Choice(str, Enum):
    ACCEPT = "accept"
    DENY = "deny"


class _CreateTeamRequest(TypedDict):
    name: str
    description: str


class _DeleteTeamRequest(TypedDict):
    team_id: str


class _UpdateTeamRequestBase(TypedDict, total=False):
    name: str
    description: str


class _UpdateTeamRequest(_UpdateTeamRequestBase):
    team_id: str


class _InviteUsersRequest(_DeleteTeamRequest):
    emails: list[str]
    contexts: list[str]


class _AcceptDenyInviteRequest(_DeleteTeamRequest):
    choice: Choice


class _GetTeamUsersRequest(_DeleteTeamRequest):
    pass


class _DeleteTeamUsersRequest(_DeleteTeamRequest):
    emails: list[str]


class _LeaveTeamRequest(_DeleteTeamRequest):
    pass


class _PremoteDemoteUserRequest(_DeleteTeamRequest):
    user_id: str


class _CreateTeamSchema(Schema):
    name = fields.String(required=True, validate=validate.Length(min=4, max=100))
    description = fields.String(required=True, validate=validate.Length(max=255))


class _DeleteTeamSchema(Schema):
    team_id = fields.String(required=True)


class _UpdateTeamSchema(_DeleteTeamSchema):
    name = fields.String(required=False, validate=validate.Length(min=4, max=100))
    description = fields.String(required=False, validate=validate.Length(max=255))


class _InviteUsersSchema(_DeleteTeamSchema):
    emails = fields.List(fields.Email(required=True), required=True)
    contexts = fields.List(fields.String(required=True), required=True)


class _AcceptDenyInviteSchema(_DeleteTeamSchema):
    choice = fields.String(validate=validate.OneOf([Choice.ACCEPT, Choice.DENY]))


class _GetTeamUsersSchema(_DeleteTeamSchema):
    pass


class _DeleteTeamUsersSchema(_DeleteTeamSchema):
    emails = fields.List(fields.Email(required=True), required=True)


class _LeaveTeamSchema(_DeleteTeamSchema):
    pass


class _PromoteDemoteUserSchema(_DeleteTeamSchema):
    user_id = fields.String(required=True)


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


def validate_invite_users_request(context: RequestContext):
    try:
        return cast(
            _InviteUsersRequest,
            _InviteUsersSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_accept_deny_invite_request(context: RequestContext):
    try:
        return cast(
            _AcceptDenyInviteRequest,
            _AcceptDenyInviteSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_get_team_users_request(context: RequestContext):
    try:
        return cast(
            _GetTeamUsersRequest,
            _GetTeamUsersSchema().load(context.query_params),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_delete_team_users_request(context: RequestContext):
    try:
        return cast(
            _DeleteTeamUsersRequest,
            _DeleteTeamUsersSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_leave_team_request(context: RequestContext):
    try:
        return cast(
            _LeaveTeamRequest,
            _LeaveTeamSchema().load(context.body),
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore


def validate_promote_demote_user_request(context: RequestContext):
    try:
        return cast(
            _PremoteDemoteUserRequest, _PromoteDemoteUserSchema().load(context.body)
        )
    except MValidationError as e:
        raise ValidationError(e.messages)  # type: ignore
