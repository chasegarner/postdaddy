# TODO (WSGI): Convert the API style

from http import HTTPStatus

from litestar import post, put

from api.request import teams_request
from api.router import team_operations_controller
from shared.common_routing import require_verified_email
from shared.principal import Principal
from shared.routing import RequestContext, respond, success


# @router.authorized_route("/team", method=HttpMethod.POST)
@require_verified_email
def create_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_create_team_request(context)
    team_id = team_operations_controller.create_team(
        principal, request["name"], request["description"]
    )
    return success({"created": team_id})


# @router.authorized_route("/team", method=HttpMethod.PUT)
def update_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_update_team_request(context)
    team_operations_controller.update_team(
        principal.user,
        request["team_id"],
        request.get("name"),
        request.get("description"),
    )
    return success()


# @router.authorized_route("/team", method=HttpMethod.DELETE)
def delete_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_request(context)
    deleted_team_id = team_operations_controller.delete_team(
        principal.user, request["team_id"]
    )
    return success({"deleted": deleted_team_id})


# @router.authorized_route("/teams/invite", method=HttpMethod.POST)
@require_verified_email
def invite_users_to_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_invite_users_request(context)
    invited_users = team_operations_controller.invite_users_to_team(
        principal, request["emails"], request["team_id"], request["contexts"]
    )
    return success({"invitees": invited_users})


# @router.authorized_route("/team/users", method=HttpMethod.GET)
def get_users_in_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_get_team_users_request(context)
    memberships = team_operations_controller.get_users_in_team(
        principal.user, request["team_id"]
    )
    return respond(HTTPStatus.OK, memberships)


# @router.authorized_route("/team/users", method=HttpMethod.PUT)
def update_team_users(_context: RequestContext, _principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


# @router.authorized_route("/team/user/promote", method=HttpMethod.PUT)
def promote_team_user(context: RequestContext, principal: Principal):
    request = teams_request.validate_promote_demote_user_request(context)
    team_operations_controller.promote_user_to_admin(
        principal.user, request["team_id"], request["user_id"]
    )
    return success({"promoted": request["user_id"]})


# @router.authorized_route("/team/user/demote", method=HttpMethod.PUT)
def demote_team_user(context: RequestContext, principal: Principal):
    request = teams_request.validate_promote_demote_user_request(context)
    team_operations_controller.demote_user_to_member(
        principal.user, request["team_id"], request["user_id"]
    )
    return success({"demoted": request["user_id"]})


# @router.authorized_route("/team/users", method=HttpMethod.DELETE)
def delete_users_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_users_request(context)
    deleted_users = team_operations_controller.delete_users_from_team(
        principal.user, request["emails"], request["team_id"]
    )
    return success({"deleted": deleted_users})


# @router.authorized_route("/teams/invite", method=HttpMethod.PUT)
@require_verified_email
def accept_or_deny_invite(context: RequestContext, principal: Principal):
    request = teams_request.validate_accept_deny_invite_request(context)
    team_id = request["team_id"]

    # TODO (PD-10): Could use a DELETE request for deny.
    if request["choice"] == teams_request.Choice.ACCEPT:
        team_operations_controller.accept_team_invite(principal.user, team_id)
    else:
        team_operations_controller.deny_team_invite(principal.user, team_id)

    return success()


# @router.authorized_route("/teams/invite", method=HttpMethod.GET)
@require_verified_email
def get_team_invites_for_user(_context: RequestContext, _principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


# @router.authorized_route("/team/membership", method=HttpMethod.DELETE)
def remove_self_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_leave_team_request(context)
    team_operations_controller.leave_team(principal.user, request["team_id"])
    return success()
