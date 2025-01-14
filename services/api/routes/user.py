from http import HTTPStatus
from typing import Any, Final, Literal, cast

from litestar import Request, get, post, put
from msgspec import Struct

from api.admin_controller import UserNotFoundError
from api.router import admin_controller, get_principal, user_operations_controller
from shared.common_routing import is_admin
from shared.flags import UserFlag
from shared.marketing.model import MarketingEmailType
from shared.routing import ErrorResponse, success


class UpdateNameRequest(Struct, frozen=True):
    name: str


@put("/user/skip-onboarding", status_code=HTTPStatus.OK, tags=["User"])
def skip_user_onboarding(request: Request) -> None:
    principal: Final = get_principal(request)
    user_operations_controller.set_user_flags(
        principal.user, set_flags=UserFlag.ONBOARDING
    )


@put("/user/name", status_code=HTTPStatus.NO_CONTENT, tags=["User"])
def update_user_name(request: Request, data: UpdateNameRequest) -> None:
    principal: Final = get_principal(request)
    user_operations_controller.update_user_name(
        principal.user, principal.auth_token, data.name
    )


class UpdateEmailRequest(Struct, frozen=True):
    email: str


@put("/user/email", status_code=HTTPStatus.NO_CONTENT, tags=["User"])
def update_user_email_address(request: Request, data: UpdateEmailRequest) -> None:
    principal: Final = get_principal(request)
    user_operations_controller.request_update_email_address(principal.user, data.email)


class _ConfirmEmailRequest(Struct, frozen=True):
    auth_id: str


# @router.authorized_route("/user/email/confirm", method=HttpMethod.POST)
@put("/user/email/confirm", tags=["User"])
def confirm_user_email_address(request: Request, data: _ConfirmEmailRequest):
    principal: Final = get_principal(request)

    result = user_operations_controller.confirm_update_email_address(
        principal.user, data.auth_id
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return success()


# @router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
@post("/user/email/resend-verify", tags=["User"])
def resend_confirmation_email(request: Request):
    principal: Final = get_principal(request)
    user_operations_controller.resend_confirm_email_update_email(principal.user)
    return success()


class _UpdatePasswordRequest(Struct, frozen=True):
    old_password: str
    new_password: str


# @router.authorized_route("/user/password/update", method=HttpMethod.POST)
@post("/user/password/update", tags=["User"])
def update_password(request: Request, data: _UpdatePasswordRequest):
    principal: Final = get_principal(request)
    if len(data.new_password) < 8 or len(data.old_password) < 8:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, "Password is less than minimum length"
        )
    user_operations_controller.update_user_password(
        auth_token=principal.auth_token,
        previous_password=data.old_password,
        new_password=data.new_password,
    )
    return success()


class _UpdateMarketingRequest(Struct, frozen=True):
    type: Literal["product_updates", "product_offers", "product_feedback"]


@put("/user/settings", status_code=HTTPStatus.NO_CONTENT, tags=["User"])
def update_user_settings(request: Request, new_settings: dict[str, Any]) -> None:
    principal: Final = get_principal(request)
    for name, value in new_settings.items():
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int | str | bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, str | int | bool], new_settings)
    user_operations_controller.update_settings(principal.user, new_settings)


# @router.authorized_route("/user/marketing/subscribe", method=HttpMethod.PUT)
@put("/user/marketing/subscribe", tags=["User"])
def subscribe_user_to_marketing_email(request: Request, data: _UpdateMarketingRequest):
    principal: Final = get_principal(request)

    user_operations_controller.subscribe_user_to_list(
        principal.user, MarketingEmailType(data.type)
    )

    return success()


# @router.authorized_route("/user/marketing/unsubscribe", method=HttpMethod.PUT)
@put("/user/marketing/unsubscribe", tags=["User"])
def unsubscribe_user_from_marketing_email(
    request: Request, data: _UpdateMarketingRequest
):
    principal: Final = get_principal(request)

    user_operations_controller.unsubscribe_user_from_list(
        principal.user, MarketingEmailType(data.type)
    )

    return success()


# @router.authorized_route(
#     "/admin/entity/find", method=HttpMethod.GET, authorizer=is_admin
# )
@get("/admin/entity/find/{id_:str}", tags=["User"])
def find_entity_id_or_email(request: Request, id_: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        matching_id = admin_controller.get_matching_email_or_entity_id(id_)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Not found")

    return success({"id": matching_id})


# @router.authorized_route("/admin/user/ban", method=HttpMethod.PUT, authorizer=is_admin)
@put("/admin/user/{user_id:str}/ban", tags=["User"])
def ban_user(request: Request, user_id: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        user_email_address = admin_controller.ban_user(user_id)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return success({"result": {"user": user_email_address, "status": "banned"}})


# @router.authorized_route(
#     "/admin/user/unban", method=HttpMethod.PUT, authorizer=is_admin
# )
@put("/admin/user/{user_id:str}/unban", tags=["User"])
def unban_user(request: Request, user_id: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    try:
        user_email_address = admin_controller.unban_user(user_id)
    except UserNotFoundError:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found")

    return success({"result": {"user": user_email_address, "status": "unbanned"}})


ROUTES = (
    skip_user_onboarding,
    update_user_name,
    update_user_email_address,
    # confirm_email_address,
    # resend_confirmation_email,
    # update_password,
    update_user_settings,
    # subscribe_user_to_marketing_email,
    # unsubscribe_user_from_marketing_email,
    # find_entity_id_or_email,
    # ban_user,
    # unban_user,
)
