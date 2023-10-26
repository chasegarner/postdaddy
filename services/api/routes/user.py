from http import HTTPStatus
from typing import Literal, TypedDict

from api.router import get_controller, router
from shared.marketing.model import MarketingEmailType
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


class _UpdateNameRequest(TypedDict):
    name: str


@router.authorized_route("/user/name", method=HttpMethod.PUT)
def update_name_on_account(context: RequestContext, principal: Principal):
    request = trycast(_UpdateNameRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Name required")

    controller = get_controller(principal)
    controller.update_user_name(principal, request["name"])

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


class _UpdateSubscriptionRequest(TypedDict):
    type: Literal["product_updates", "product_offers", "product_feedback"]


@router.authorized_route("/user/marketing/subscribe", method=HttpMethod.PUT)
def subscribe_user_to_markering_email(context: RequestContext, principal: Principal):
    request = trycast(_UpdateSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing list type")

    controller = get_controller(principal)

    controller.subscribe_user_to_list(principal, MarketingEmailType(request["type"]))

    return success()


@router.authorized_route("/user/marketing/unsubscribe", method=HttpMethod.PUT)
def unsubscribe_user_from_markering_email(
    context: RequestContext, principal: Principal
):
    request = trycast(_UpdateSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing list type")

    controller = get_controller(principal)

    controller.unsubscribe_user_from_list(
        principal, MarketingEmailType(request["type"])
    )

    return success()
