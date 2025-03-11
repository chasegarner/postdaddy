from http import HTTPStatus
from typing import Any, Final, Literal, cast

from litestar import Request, post, put
from msgspec import Struct

from api.model import SuccessResponse
from api.router import get_principal, user_operations_controller
from shared.flags import UserFlag
from shared.marketing.model import MarketingEmailType
from shared.routing import ErrorResponse


class UpdateNameRequest(Struct, frozen=True):
    name: str


@put("/user/name", status_code=HTTPStatus.OK, tags=["User"])
async def update_user_name(
    request: Request, data: UpdateNameRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    user_operations_controller.update_user_name(
        principal.user, principal.auth_token, data.name
    )
    return SuccessResponse(data=None)


class UpdateEmailRequest(Struct, frozen=True):
    email: str


@put("/user/email", status_code=HTTPStatus.OK, tags=["User"])
async def update_user_email_address(
    request: Request, data: UpdateEmailRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    user_operations_controller.request_update_email_address(principal.user, data.email)
    return SuccessResponse(data=None)


class _ConfirmEmailRequest(Struct, frozen=True):
    auth_id: str


@put("/user/email/confirm", status_code=HTTPStatus.OK, tags=["User"])
async def confirm_user_email_address(
    request: Request, data: _ConfirmEmailRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)

    result = user_operations_controller.confirm_update_email_address(
        principal.user, data.auth_id
    )
    if not result:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Email address could not be confirmed"
        )
    return SuccessResponse(data=None)


@post("/user/email/resend-verify", status_code=HTTPStatus.OK, tags=["User"])
async def resend_user_confirmation_email(request: Request) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    user_operations_controller.resend_confirm_email_update_email(principal.user)
    return SuccessResponse(data=None)


class _UpdatePasswordRequest(Struct, frozen=True):
    old_password: str
    new_password: str


@put("/user/password", status_code=HTTPStatus.OK, tags=["User"])
async def update_user_password(
    request: Request, data: _UpdatePasswordRequest
) -> SuccessResponse[None]:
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
    return SuccessResponse(data=None)


@put("/user/settings", status_code=HTTPStatus.OK, tags=["User"])
async def update_user_settings(
    request: Request, new_settings: dict[str, Any]
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    for name, value in new_settings.items():
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int | str | bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, str | int | bool], new_settings)
    user_operations_controller.update_settings(principal.user, new_settings)
    return SuccessResponse(data=None)


@put("/user/skip-onboarding", status_code=HTTPStatus.OK, tags=["User"])
async def skip_user_onboarding(request: Request) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    user_operations_controller.set_user_flags(
        principal.user, set_flags=UserFlag.ONBOARDING
    )
    return SuccessResponse(data=None)


class _UpdateMarketingRequest(Struct, frozen=True):
    type: Literal["product_updates", "product_offers", "product_feedback"]


@put("/user/marketing/subscribe", status_code=HTTPStatus.OK, tags=["User"])
async def subscribe_user_to_marketing_email(
    request: Request, data: _UpdateMarketingRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)

    user_operations_controller.subscribe_user_to_list(
        principal.user, MarketingEmailType(data.type)
    )
    return SuccessResponse(data=None)


@put("/user/marketing/unsubscribe", status_code=HTTPStatus.OK, tags=["User"])
async def unsubscribe_user_from_marketing_email(
    request: Request, data: _UpdateMarketingRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)

    user_operations_controller.unsubscribe_user_from_list(
        principal.user, MarketingEmailType(data.type)
    )
    return SuccessResponse(data=None)


ROUTES = (
    update_user_name,
    update_user_email_address,
    confirm_user_email_address,
    resend_user_confirmation_email,
    update_user_password,
    update_user_settings,
    skip_user_onboarding,
    subscribe_user_to_marketing_email,
    unsubscribe_user_from_marketing_email,
)
