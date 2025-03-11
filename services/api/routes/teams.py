from http import HTTPStatus
from typing import Any, Final, Literal, TypedDict

from litestar import Request, delete, get, post, put
from msgspec import Struct

from api.model import SuccessResponse
from api.router import get_principal, team_operations_controller


class CreateTeamRequest(Struct, frozen=True):
    name: str
    description: str


class CreateTeamResponse(TypedDict):
    created: str


# @require_verified_email
@post("/teams")
async def create_team(
    request: Request, data: CreateTeamRequest
) -> SuccessResponse[CreateTeamResponse]:
    principal: Final = get_principal(request)
    team_id = team_operations_controller.create_team(
        principal, data.name, data.description
    )
    return SuccessResponse(data={"created": team_id})


class UpdateTeamRequest(Struct, frozen=True):
    name: str | None = None
    description: str | None = None


@put("/teams/{team_id:str}")
async def update_team(
    request: Request, team_id: str, data: UpdateTeamRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    team_operations_controller.update_team(
        principal.user,
        team_id,
        data.name,
        data.description,
    )
    return SuccessResponse(data=None)


class DeleteTeamResponse(TypedDict):
    deleted: str


@delete("/teams/{team_id:str}", status_code=HTTPStatus.OK)
async def delete_team(
    request: Request, team_id: str
) -> SuccessResponse[DeleteTeamResponse]:
    principal: Final = get_principal(request)
    deleted_team_id = team_operations_controller.delete_team(principal.user, team_id)
    return SuccessResponse(data={"deleted": deleted_team_id})


class InviteUsersToTeamBody(Struct, frozen=True):
    emails: list[str]
    contexts: list[str]


class InvitedUsersResponse(TypedDict):
    invitees: list[str]


# @require_verified_email
@post("/teams/{team_id:str}/invite")
async def invite_users_to_team(
    request: Request, team_id: str, data: InviteUsersToTeamBody
) -> SuccessResponse[InvitedUsersResponse]:
    principal: Final = get_principal(request)
    # TODO: Validate email addresses at some point in the pipeline
    invited_users = team_operations_controller.invite_users_to_team(
        principal,
        data.emails,
        team_id,
        data.contexts,
    )
    return SuccessResponse(data={"invitees": invited_users})


@get("/teams/{team_id:str}/users")
async def get_users_in_team(request: Request, team_id: str) -> SuccessResponse[Any]:
    principal: Final = get_principal(request)
    memberships = team_operations_controller.get_users_in_team(principal.user, team_id)
    return SuccessResponse(data=memberships)


# ruff: noqa: ARG001
@put("/team/{team_id:str}/users", status_code=HTTPStatus.NOT_IMPLEMENTED)
async def update_team_users(team_id: str) -> None:
    return None


class PromotedResponse(TypedDict):
    promoted: str


@put("/teams/{team_id:str}/user/{user_id:str}/promote")
async def promote_team_user(
    request: Request, team_id: str, user_id: str
) -> SuccessResponse[PromotedResponse]:
    principal: Final = get_principal(request)
    team_operations_controller.promote_user_to_admin(principal.user, team_id, user_id)
    return SuccessResponse(data={"promoted": user_id})


class DemotedResponse(TypedDict):
    demoted: str


@put("/teams/{team_id:str}/user/{user_id:str}/demote")
async def demote_team_user(request: Request, team_id: str, user_id: str):
    principal: Final = get_principal(request)
    team_operations_controller.demote_user_to_member(principal.user, team_id, user_id)
    return SuccessResponse(data={"demoted": user_id})


class DeleteUsersFromTeamBody(Struct, frozen=True):
    emails: list[str]


class DeleteUsersFromTeamResponse(TypedDict):
    deleted: list[str]


@delete("/teams/{team_id:str}/users", status_code=HTTPStatus.OK)
async def delete_users_from_team(
    request: Request, team_id: str, data: DeleteUsersFromTeamBody
) -> SuccessResponse[DeleteUsersFromTeamResponse]:
    principal: Final = get_principal(request)
    deleted_users = team_operations_controller.delete_users_from_team(
        principal.user, data.emails, team_id
    )
    return SuccessResponse(data={"deleted": deleted_users})


class AcceptDenyInviteBody(Struct, frozen=True):
    choice: Literal["accept", "deny"]


# @require_verified_email
@put("/teams/{team_id:str}/invite")
async def accept_or_deny_invite(
    request: Request, team_id: str, data: AcceptDenyInviteBody
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)

    # TODO (PD-10): Could use a DELETE request for deny.
    if data.choice == "accept":
        team_operations_controller.accept_team_invite(principal.user, team_id)
    elif data.choice == "deny":
        team_operations_controller.deny_team_invite(principal.user, team_id)

    return SuccessResponse(data=None)


# @require_verified_email
@get("/teams/invite", status_code=HTTPStatus.NOT_IMPLEMENTED)
async def get_team_invites_for_user() -> None:
    return None


@delete("/teams/{team_id:str}/membership", status_code=HTTPStatus.OK)
async def remove_self_from_team(
    request: Request, team_id: str
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    team_operations_controller.leave_team(principal.user, team_id)
    return SuccessResponse(data=None)
