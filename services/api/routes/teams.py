from http import HTTPStatus

from api.request import teams_request
from api.router import require_verified_email, router, user_controller
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, respond, success


@require_verified_email
@router.authorized_route("/team", method=HttpMethod.POST)
def create_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_create_team_request(context)
    team_id = user_controller.create_team(
        principal, request["name"], request["description"]
    )
    return success({"created": team_id})


@router.authorized_route("/team", method=HttpMethod.PUT)
def update_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_update_team_request(context)
    team_info = user_controller.update_team(
        principal, request["team_id"], request["name"], request["description"]
    )
    return respond(HTTPStatus.OK, team_info)


@router.authorized_route("/team", method=HttpMethod.DELETE)
def delete_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_request(context)
    deleted_team_id = user_controller.delete_team(principal, request["team_id"])
    return success({"deleted": deleted_team_id})


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.POST)
def invite_users_to_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_invite_users_request(context)
    invited_users = user_controller.invite_users_to_team(
        principal, request["emails"], request["team_id"], request["contexts"]
    )
    return success({"invitees": invited_users})


@router.authorized_route("/team/users", method=HttpMethod.GET)
def get_users_in_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_get_team_users_request(context)
    memberships = user_controller.get_users_in_team(principal, request["team_id"])
    return respond(HTTPStatus.OK, memberships)


@router.authorized_route("/team/users", method=HttpMethod.PUT)
def update_team_users(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@router.authorized_route("/team/users", method=HttpMethod.DELETE)
def delete_users_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_users_request(context)
    deleted_users = user_controller.delete_users_from_team(
        principal, request["emails"], request["team_id"]
    )
    return success({"deleted": deleted_users})


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.PUT)
def accept_or_deny_invite(context: RequestContext, principal: Principal):
    request = teams_request.validate_accept_deny_invite_request(context)
    team_id = request["team_id"]

    # TODO: Could use a DELETE request for deny.
    if request["choice"] == teams_request.Choice.ACCEPT:
        user_controller.accept_team_invite(principal, team_id)
    else:
        user_controller.deny_team_invite(principal, team_id)

    return success()


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.GET)
def get_team_invites_for_user(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@router.authorized_route("/team/membership", method=HttpMethod.DELETE)
def remove_self_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_leave_team_request(context)
    user_controller.leave_team(principal, request["team_id"])
    return success()
