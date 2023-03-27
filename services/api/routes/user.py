from http import HTTPStatus

from api.router import get_controller, router, user_manager
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success


@router.authorized_route("/user", method=HttpMethod.PUT)
def update_account_information(context: RequestContext, principal: Principal):
    attributes: dict[str, str] = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    controller = get_controller(principal)
    controller.update_user_attributes(principal, attributes)
    if name:
        user_manager.update_name(principal.entity_id, name)
    return success()


@router.authorized_route("/user/email/update", method=HttpMethod.PUT)
def update_email_address(context: RequestContext, principal: AuthenticatedPrincipal):
    controller = get_controller(principal)
    controller.request_update_email_address(
        principal.user,
        context.body["new_email"],
    )
    return success()


@router.authorized_route("/user/email/confirm", method=HttpMethod.POST)
def confirm_email_address(context: RequestContext, principal: AuthenticatedPrincipal):
    if "auth_id" not in context.body:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad email confirmation")

    try:
        auth_id = context.body["auth_id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    result = get_controller(principal).confirm_update_email_address(
        principal.user, auth_id
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return success()


@router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
def resend_confirmation_email(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    get_controller(principal).resend_confirm_email_update_email(principal.user)
    return success()


@router.authorized_route("/user/password/update", method=HttpMethod.POST)
def update_password(context: RequestContext, principal: Principal):
    old_password = context.body.get("old_password")
    new_password = context.body.get("new_password")
    if not isinstance(old_password, str) or not isinstance(new_password, str):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing old and/or new password")
    if len(new_password) < 8 or len(old_password) < 8:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, "Password is less than minimum length"
        )
    controller = get_controller(principal)
    controller.update_user_password(
        principal,
        context.body["old_password"],
        context.body["new_password"],
    )
    return success()
