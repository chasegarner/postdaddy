from http import HTTPStatus

from api.router import router, user_controller
from shared.error import PreconditionError
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success


@router.authorized_route("/user", method=HttpMethod.PUT)
def update_account_information(context: RequestContext, principal: Principal):
    attributes: dict[str, str] = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    principal.user.update_attributes(attributes)
    return success()


@router.authorized_route("/user/email/update", method=HttpMethod.PUT)
def update_email_address(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    user_controller.email_updater.update_email_address(
        principal.user.unprefixed_id,
        context.body["new_email"],
        principal.user.email,
        previous_email_verified=principal.user.email_verified,
    )
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/confirm", method=HttpMethod.POST)
def confirm_email_address(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    if "auth_id" not in context.body:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad email confirmation")

    try:
        auth_id = context.body["auth_id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    result = user_controller.email_updater.confirm_change_record(
        principal.user.unprefixed_id, auth_id, principal.user.email_verified
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
def resend_confirmation_email(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    if not principal.user.email_verified:
        user_controller.email_updater.resend_confirm_email_message(
            principal.user.unprefixed_id, principal.user.email
        )
    return respond(HTTPStatus.OK)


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
    principal.user.update_password(
        context.body["old_password"],
        context.body["new_password"],
    )
    return success()
