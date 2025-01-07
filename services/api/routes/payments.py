# pyright: reportUnknownArgumentType=false

from http import HTTPStatus
import logging
from typing import Any, Final, ReadOnly, TypedDict, cast

from api.controller.payments_controller import (
    NoSubscriptionError,
    SubscriptionBillingDateReachedError,
    SubscriptionExistsError,
    SubscriptionFeatureDisabledError,
    SubscriptionLockedTierError,
    SubscriptionReferenceOutOfDateError,
    SubscriptionUpdateInProgressError,
)
from api.router import payments_controller, router
from shared.payments.churn import ChurnCode
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    TypedErrorResponse,
    success,
)
from shared.subscription import SubscriptionPeriod
from shared.tc import trycast

logger: Final = logging.getLogger(__name__)


@router.route("/public/subscription/prices", method=HttpMethod.GET)
def get_public_prices(_context: RequestContext):
    (
        price_data,
        all_plan_features,
    ) = payments_controller.get_subscription_prices_and_features(None)
    return success(
        cast(
            dict[str, Any],
            {"subscriptions": {**price_data, "features": all_plan_features}},
        )
    )


@router.authorized_route("/subscription/prices", method=HttpMethod.GET)
def get_authorized_prices(_context: RequestContext, principal: Principal):
    (
        price_data,
        all_plan_features,
    ) = payments_controller.get_subscription_prices_and_features(principal)
    return success(
        cast(
            dict[str, Any],
            {"subscriptions": {**price_data, "features": all_plan_features}},
        )
    )


@router.authorized_route("/subscription/update/prices", method=HttpMethod.GET)
def get_prices_for_user(_context: RequestContext, principal: Principal):
    try:
        (
            price_data,
            all_plan_features,
            buyable_caveat,
        ) = payments_controller.get_subscription_update_pricing_for_user(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")

    return success(
        cast(
            dict[str, Any],
            {
                "subscriptions": {**price_data, "features": all_plan_features},
                "caveat": buyable_caveat,
            },
        )
    )


class _InitiateSubscriptionRequest(TypedDict):
    plan: ReadOnly[str]
    period: ReadOnly[SubscriptionPeriod]


@router.authorized_route("/subscription/initiate", method=HttpMethod.GET)
def initiate_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_InitiateSubscriptionRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid subscription request")

    try:
        checkout_url = payments_controller.get_subscription_checkout_url(
            principal, request["plan"], request["period"]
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

    return success({"url": checkout_url})


@router.authorized_route("/subscription/comp", method=HttpMethod.GET)
def get_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    try:
        offer_details = (
            payments_controller.get_complimentary_subscription_offer_details(principal)
        )
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    return success(offer_details)


@router.authorized_route("/subscription/comp/accept", method=HttpMethod.POST)
def accept_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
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

    return success({"url": checkout_url})


@router.authorized_route("/subscription/comp/deny", method=HttpMethod.POST)
def deny_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    try:
        payments_controller.deny_complimentary_subscription_offer(principal)
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    return success()


class _CancelSubscriptionRequest(TypedDict):
    code: ReadOnly[str]
    feedback: ReadOnly[str]


@router.authorized_route("/subscription/cancel", method=HttpMethod.PUT)
def cancel_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_CancelSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing feedback data")

    try:
        churn_code = ChurnCode(request["code"])
    except ValueError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad churn code")

    try:
        payments_controller.cancel_subscription(
            principal, churn_code, request["feedback"]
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

    return success()


@router.authorized_route("/subscription/cancel/undo", method=HttpMethod.PUT)
def undo_cancel_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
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

    return success()


@router.authorized_route("/subscription/payment/change", method=HttpMethod.GET)
def get_update_payment_method_url(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    try:
        update_url = payments_controller.get_update_payment_method_url(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")

    return success({"url": update_url})


@router.authorized_route("/subscription/payment/next", method=HttpMethod.GET)
def get_next_payment(_context: RequestContext, principal: Principal):
    try:
        next_update_price = payments_controller.get_next_update_price(principal)
    except NoSubscriptionError:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "no-subscription")
    return success({"next": next_update_price})


class _UpdateSubscriptionRequest(TypedDict):
    plan: ReadOnly[str]
    period: ReadOnly[SubscriptionPeriod]
    confirm: ReadOnly[bool]
    current_plan: ReadOnly[str]
    current_period: ReadOnly[SubscriptionPeriod]


@router.authorized_route("/subscription/update", method=HttpMethod.PUT)
def update_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_UpdateSubscriptionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")

    try:
        update_data = payments_controller.update_subscription(
            principal,
            plan_name=request["plan"],
            billing_period=request["period"],
            client_provided_current_plan_name=request["current_plan"],
            client_provided_current_billing_period=request["current_period"],
            confirm=request["confirm"],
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

    return success(update_data)


@router.authorized_route("/subscription/payment", method=HttpMethod.GET)
def get_payment_method(_context: RequestContext, principal: Principal):
    return success({"card": payments_controller.get_payment_method(principal)})


@router.authorized_route("/subscription/confirm", method=HttpMethod.GET)
def confirm_subscription(_context: RequestContext, principal: Principal):
    return success({"confirmed": payments_controller.is_subscription_active(principal)})
