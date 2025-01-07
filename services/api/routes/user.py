from http import HTTPStatus
from typing import Literal, ReadOnly, TypedDict

from api.admin_controller import UserNotFoundError
from api.router import admin_controller, router, user_operations_controller
from shared.common_routing import is_admin
from shared.marketing.model import MarketingEmailType
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


class _UpdateNameRequest(TypedDict):
    name: ReadOnly[str]


@router.authorized_route("/user/name", method=HttpMethod.PUT)
def update_name_on_account(context: RequestContext, principal: Principal):
    request = trycast(_UpdateNameRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Name required")

    user_operations_controller.update_user_name(
        principal.user, principal.auth_token, request["name"]
    )

    return success()


@router.authorized_route("/user/email/update", method=HttpMethod.PUT)
def update_email_address(context: RequestContext, principal: AuthenticatedPrincipal):
    user_operations_controller.request_update_email_address(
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
    result = user_operations_controller.confirm_update_email_address(
        principal.user, auth_id
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return success()


@router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
def resend_confirmation_email(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    user_operations_controller.resend_confirm_email_update_email(principal.user)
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
    user_operations_controller.update_user_password(
        auth_token=principal.auth_token,
        previous_password=old_password,
        new_password=new_password,
    )
    return success()


class _UpdateSubscriptionRequest(TypedDict):
    type: ReadOnly[Literal["product_updates", "product_offers", "product_feedback"]]


@router.authorized_route("/user/marketing/subscribe", method=HttpMethod.PUT)
def subscribe_user_to_markering_email(context: RequestContext, principal: Principal):
    request = trycast(_UpdateSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing list type")

    user_operations_controller.subscribe_user_to_list(
        principal.user, MarketingEmailType(request["type"])
    )

    return success()


@router.authorized_route("/user/marketing/unsubscribe", method=HttpMethod.PUT)
def unsubscribe_user_from_markering_email(
    context: RequestContext, principal: Principal
):
    request = trycast(_UpdateSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing list type")

    user_operations_controller.unsubscribe_user_from_list(
        principal.user, MarketingEmailType(request["type"])
    )

    return success()


class _FindIdRequest(TypedDict):
    id: ReadOnly[str]


@router.authorized_route(
    "/admin/entity/find", method=HttpMethod.GET, authorizer=is_admin
)
def find_entity_id_or_email(context: RequestContext, _principal: Principal):
    request = trycast(_FindIdRequest, context.query_params)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing id")

    try:
        matching_id = admin_controller.get_matching_email_or_entity_id(request["id"])
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Not found")

    return success({"id": matching_id})


class _BanUnbanRequest(TypedDict):
    id: ReadOnly[str]


@router.authorized_route("/admin/user/ban", method=HttpMethod.PUT, authorizer=is_admin)
def ban_user(context: RequestContext, _principal: Principal):
    request = trycast(_BanUnbanRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing id")

    try:
        user_email_address = admin_controller.ban_user(request["id"])
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return success({"result": {"user": user_email_address, "status": "banned"}})


@router.authorized_route(
    "/admin/user/unban", method=HttpMethod.PUT, authorizer=is_admin
)
def unban_user(context: RequestContext, _principal: Principal):
    request = trycast(_BanUnbanRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing id")

    try:
        user_email_address = admin_controller.unban_user(request["id"])
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return success({"result": {"user": user_email_address, "status": "unbanned"}})
