from http import HTTPStatus

from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success


@router.authorized_route("/user", method=HttpMethod.PUT)
def update_account_information(context: RequestContext, principal: Principal):
    attributes: dict[str, str] = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    controller = get_controller(principal)
    controller.update_user_attributes(principal, attributes)
    return success()


@router.authorized_route("/user/email/update", method=HttpMethod.PUT)
def update_email_address(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    controller.request_update_email_address(
        principal,
        principal.user.email,
        context.body["new_email"],
        principal.user.email_verified,
    )
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/confirm", method=HttpMethod.POST)
def confirm_email_address(context: RequestContext, principal: Principal):
    if "auth_id" not in context.body:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad email confirmation")

    try:
        auth_id = context.body["auth_id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    result = get_controller(principal).confirm_update_email_address(principal, auth_id)
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
def resend_confirmation_email(context: RequestContext, principal: Principal):
    get_controller(principal).resend_confirm_email_update_email(principal)
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/password/update", method=HttpMethod.POST)
def update_password(context: RequestContext, principal: Principal):
    if principal.user.is_federated():
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "Cannot update the password for a user signed in via social login",
        )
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
