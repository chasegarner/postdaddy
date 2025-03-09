# pyright: reportUnknownArgumentType=false

from http import HTTPStatus
import logging
from typing import Final, NotRequired, TypedDict

from litestar import Request, get, post, put
from msgspec import Struct

from api.controller.payments_controller import (
    CompOfferDetails,
    NoSubscriptionError,
    SubscriptionBillingDateReachedError,
    SubscriptionExistsError,
    SubscriptionFeatureDisabledError,
    SubscriptionLockedTierError,
    SubscriptionReferenceOutOfDateError,
    SubscriptionUpdateInProgressError,
    UpdateSubscriptionResponse,
)
from api.model import SuccessResponse
from api.router import get_principal, payments_controller
from shared.config import PersonalLimits
from shared.lemonsqueezy.ls import SimplePrice
from shared.payments.churn import ChurnCode
from shared.payments.model import Prices, Sale
from shared.routing import ErrorResponse, TypedErrorResponse
from shared.subscription import SubscriptionPeriod, UserVisibleCardInfo

logger: Final = logging.getLogger(__name__)


class CheckoutUrlResponse(TypedDict):
    url: str


class _InnerSubscriptionPricesResponse(TypedDict):
    prices: Prices
    sale: NotRequired[Sale]
    features: dict[str, PersonalLimits]


class SubscriptionPricesResponse(TypedDict):
    subscriptions: _InnerSubscriptionPricesResponse


@get("/public/subscription/prices", status_code=HTTPStatus.OK)
async def get_public_prices() -> SuccessResponse[SubscriptionPricesResponse]:
    (
        price_data,
        all_plan_features,
    ) = payments_controller.get_subscription_prices_and_features(None)
    return SuccessResponse(
        data={"subscriptions": {**price_data, "features": all_plan_features}}
    )


@get("/subscription/prices", status_code=HTTPStatus.OK)
async def get_authorized_prices(
    request: Request,
) -> SuccessResponse[SubscriptionPricesResponse]:
    principal: Final = get_principal(request)
    (
        price_data,
        all_plan_features,
    ) = payments_controller.get_subscription_prices_and_features(principal)
    return SuccessResponse(
        data={"subscriptions": {**price_data, "features": all_plan_features}}
    )


class SubscriptionPricesWithCaveatResponse(SubscriptionPricesResponse):
    caveat: bool


@get("/subscription/update/prices", status_code=HTTPStatus.OK)
async def get_prices_for_user(
    request: Request,
) -> SuccessResponse[SubscriptionPricesWithCaveatResponse]:
    principal: Final = get_principal(request)
    try:
        (
            price_data,
            all_plan_features,
            buyable_caveat,
        ) = payments_controller.get_subscription_update_pricing_for_user(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")

    return SuccessResponse(
        data={
            "subscriptions": {**price_data, "features": all_plan_features},
            "caveat": buyable_caveat,
        }
    )


class _InitiateSubscriptionRequest(Struct, frozen=True):
    plan: str
    period: SubscriptionPeriod


@get("/subscription/initiate")
async def initiate_subscription(
    request: Request, query: _InitiateSubscriptionRequest
) -> SuccessResponse[CheckoutUrlResponse]:
    principal: Final = get_principal(request)

    try:
        checkout_url = payments_controller.get_subscription_checkout_url(
            principal, query.plan, query.period
        )
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")
    except SubscriptionLockedTierError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Failed to create a checkout with your special pricing. Please contact support.",
        )
    except SubscriptionFeatureDisabledError:
        raise TypedErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, "new-subscriptions-disabled"
        )

    return SuccessResponse(data={"url": checkout_url})


@get("/subscription/comp")
async def get_complimentary_subscription(
    request: Request,
) -> SuccessResponse[CompOfferDetails]:
    principal: Final = get_principal(request)
    try:
        offer_details = (
            payments_controller.get_complimentary_subscription_offer_details(principal)
        )
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    return SuccessResponse(data=offer_details)


@post("/subscription/comp/accept")
async def accept_complimentary_subscription(
    request: Request,
) -> SuccessResponse[CheckoutUrlResponse]:
    principal: Final = get_principal(request)
    try:
        checkout_url = payments_controller.get_complimentary_subscription_checkout_url(
            principal
        )
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")
    except SubscriptionFeatureDisabledError:
        raise TypedErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, "new-subscriptions-disabled"
        )

    return SuccessResponse(data={"url": checkout_url})


@post("/subscription/comp/deny")
async def deny_complimentary_subscription(request: Request) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    try:
        payments_controller.deny_complimentary_subscription_offer(principal)
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    return SuccessResponse(data=None)


class _CancelSubscriptionRequest(Struct, frozen=True):
    code: str
    feedback: str


@put("/subscription/cancel", status_code=HTTPStatus.OK)
async def cancel_subscription(
    request: Request, data: _CancelSubscriptionRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    try:
        churn_code = ChurnCode(data.code)
    except ValueError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad churn code")

    try:
        payments_controller.cancel_subscription(principal, churn_code, data.feedback)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")
    except SubscriptionBillingDateReachedError:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "subscription-changes-not-allowed",
            {"reason": "subscription-billing-period-reached"},
        )
    except SubscriptionUpdateInProgressError:
        raise TypedErrorResponse(HTTPStatus.CONFLICT, "subscription-update-in-progress")

    return SuccessResponse(data=None)


@put("/subscription/cancel/undo", status_code=HTTPStatus.OK)
async def undo_cancel_subscription(request: Request) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    try:
        payments_controller.resume_subscription(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")
    except SubscriptionBillingDateReachedError:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "subscription-changes-not-allowed",
            {"reason": "subscription-billing-period-reached"},
        )
    except SubscriptionFeatureDisabledError:
        raise TypedErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, "resume-subscription-disabled"
        )
    except Exception:
        logger.exception("Error restoring subscription for user %s", principal.user.id)
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Error restoring subscription"
        )

    return SuccessResponse(data=None)


@get("/subscription/payment/change", status_code=HTTPStatus.OK)
async def get_update_payment_method_url(
    request: Request,
) -> SuccessResponse[CheckoutUrlResponse]:
    principal: Final = get_principal(request)
    try:
        update_url = payments_controller.get_update_payment_method_url(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")

    return SuccessResponse(data={"url": update_url})


class NextPaymentResponse(TypedDict):
    next: SimplePrice | None


# @router.authorized_route("/subscription/payment/next", method=HttpMethod.GET)
@get("/subscription/payment/next")
async def get_next_payment(request: Request) -> SuccessResponse[NextPaymentResponse]:
    principal: Final = get_principal(request)
    try:
        next_update_price = payments_controller.get_next_update_price(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")
    return SuccessResponse(data={"next": next_update_price})


class _UpdateSubscriptionRequest(Struct, frozen=True):
    plan: str
    period: SubscriptionPeriod
    confirm: bool
    current_plan: str
    current_period: SubscriptionPeriod


# @router.authorized_route("/subscription/update", method=HttpMethod.PUT)
@put("/subscription/update")
async def update_subscription(
    request: Request, data: _UpdateSubscriptionRequest
) -> SuccessResponse[UpdateSubscriptionResponse]:
    principal: Final = get_principal(request)
    try:
        update_data = payments_controller.update_subscription(
            principal,
            plan_name=data.plan,
            billing_period=data.period,
            client_provided_current_plan_name=data.current_plan,
            client_provided_current_billing_period=data.current_period,
            confirm=data.confirm,
        )
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")
    except SubscriptionBillingDateReachedError:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "subscription-changes-not-allowed",
            {"reason": "subscription-billing-period-reached"},
        )
    except SubscriptionUpdateInProgressError:
        raise TypedErrorResponse(HTTPStatus.CONFLICT, "subscription-update-in-progress")
    except SubscriptionReferenceOutOfDateError:
        raise TypedErrorResponse(
            HTTPStatus.CONFLICT, "subscription-state-out-of-date-error"
        )
    except SubscriptionFeatureDisabledError:
        raise TypedErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, "update-subscription-disabled"
        )

    return SuccessResponse(data=update_data)


class GetPaymentMethodResponse(TypedDict):
    card: UserVisibleCardInfo | None


@get("/subscription/payment", status_code=HTTPStatus.OK)
async def get_payment_method(
    request: Request,
) -> SuccessResponse[GetPaymentMethodResponse]:
    principal: Final = get_principal(request)
    return SuccessResponse(
        data={"card": payments_controller.get_payment_method(principal)}
    )


class ConfirmSubscriptionResponse(TypedDict):
    confirmed: bool


@get("/subscription/confirm", status_code=HTTPStatus.OK)
async def confirm_subscription(
    request: Request,
) -> SuccessResponse[ConfirmSubscriptionResponse]:
    principal: Final = get_principal(request)
    return SuccessResponse(
        data={"confirmed": payments_controller.is_subscription_active(principal)}
    )


ROUTES = (
    get_public_prices,
    get_authorized_prices,
    get_prices_for_user,
    initiate_subscription,
    get_complimentary_subscription,
    accept_complimentary_subscription,
    deny_complimentary_subscription,
    cancel_subscription,
    undo_cancel_subscription,
    get_update_payment_method_url,
    get_next_payment,
    update_subscription,
    get_payment_method,
    confirm_subscription,
)
