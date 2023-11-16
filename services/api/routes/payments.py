# pyright: reportUnknownArgumentType=false

from http import HTTPStatus
import logging
from typing import Any, TypedDict, cast

from api.controller.payments_controller import (
    InvalidSubscriptionOptionError,
    NoSubscriptionError,
    SubscriptionExistsError,
)
from api.router import payments_controller, router
from shared.payments.churn import ChurnCode
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.subscription import SubscriptionPeriod
from shared.tc import trycast

logger = logging.getLogger(__name__)

# TODO: Move to "PaymentsController"

# _user_manager = ReadOnlyUserManager(
#     NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME)),
#     HighLevelCognitoClient(_USER_POOL_ID),
# )


@router.route("/public/subscription/prices", method=HttpMethod.GET)
def get_prices(_context: RequestContext):
    (
        price_data,
        all_plan_features,
    ) = payments_controller.get_subscription_prices_and_features()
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
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")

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
    plan: str
    period: SubscriptionPeriod


@router.authorized_route("/subscription/initiate", method=HttpMethod.GET)
def initiate_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_InitiateSubscriptionRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid subscription request")

    try:
        checkout_url = payments_controller.get_subscription_checkout_url(
            principal, request["plan"], request["period"]
        )
    except InvalidSubscriptionOptionError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Plan type is not valid")
    except SubscriptionExistsError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    return success({"url": checkout_url})


# class _GrantComplimentarySubscriptionOfferRequest(TypedDict):
#     email: str
#     plan: Literal["basic", "standard", "premium"]
#     period: SubscriptionPeriod


# @router.authorized_route("/subscription/comp/grant", method=HttpMethod.POST)
# def grant_complimentary_subscription_offer(
#     context: RequestContext, principal: AuthenticatedPrincipal
# ):
#     if not principal.user.admin:
#         raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unauthorized")

#     request = trycast(_GrantComplimentarySubscriptionOfferRequest, context.body)
#     if not request:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

#     if request["email"].strip() == "":
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

#     # TODO: Need ability to index on email address on users table
#     user = _user_manager.get_user_by_email_address(request["email"])

#     if not user:
#         raise ErrorResponse(
#             HTTPStatus.BAD_REQUEST, f"No user with email address \"{request['email']}\""
#         )

#     existing_offer = _subscription_manager.get_complimentary_subscription_offer(user.id)

#     if existing_offer:
#         raise ErrorResponse(
#             HTTPStatus.CONFLICT, "An offer has already been granted to the user"
#         )

#     _subscription_manager.write_complimentary_subscription_offer(
#         user.id, request["plan"], request["period"]
#     )
#     _email_sender.send_email(
#         "Notification",
#         principal.user.email,
#         "Complimentary Subscription Offer",
#         f"You've received a free subscription offer for PostDaddy! Accept or deny the offer here: https://app.{DOMAIN_NAME}/settings/subscription",
#     )

#     return success()


# class _RevokeComplimentarySubscriptionOfferRequest(TypedDict):
#     email: str


# @router.authorized_route("/subscription/comp", method=HttpMethod.DELETE)
# def revoke_complimentary_subscription_offer(
#     context: RequestContext, principal: AuthenticatedPrincipal
# ):
#     if not principal.user.admin:
#         raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unauthorized")

#     request = trycast(_RevokeComplimentarySubscriptionOfferRequest, context.body)
#     if not request:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

#     if request["email"].strip() == "":
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

#     user = _user_manager.get_user_by_email_address(request["email"])

#     if not user:
#         raise ErrorResponse(
#             HTTPStatus.BAD_REQUEST, f"No user with email address \"{request['email']}\""
#         )

#     _subscription_manager.revoke_complimentary_subscription_offer(
#         user.id,
#     )

#     return success()


# @router.authorized_route("/subscription/comp", method=HttpMethod.GET)
# def get_complimentary_subscription(
#     _context: RequestContext, principal: AuthenticatedPrincipal
# ):
#     existing_subscription = _subscription_manager.get_subscription(principal.user.id)
#     if existing_subscription is not None:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

#     if not (
#         comp := _subscription_manager.get_complimentary_subscription_offer(
#             principal.user.id
#         )
#     ):
#         raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

#     app_config = get_app_config()

#     price = _pricing_manager.get_price_for_product_type_and_tier(
#         pricing_config=app_config["pricing"],
#         pricing_category="personal",
#         subscription_plan=comp["plan"],
#         period=comp["period"],
#         tier=None,
#     )

#     return success(
#         {
#             "subscription": {
#                 "plan": comp["plan"],
#                 "period": comp["period"],
#                 "features": app_config["limits"]["personal"][comp["plan"]],
#             },
#             "normal_price": price,
#         }
#     )


# @router.authorized_route("/subscription/comp/accept", method=HttpMethod.POST)
# def accept_complimentary_subscription(
#     _context: RequestContext, principal: AuthenticatedPrincipal
# ):
#     existing_subscription = _subscription_manager.get_subscription(principal.user.id)
#     if existing_subscription is not None:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

#     if not (
#         comp := _subscription_manager.get_complimentary_subscription_offer(
#             principal.user.id
#         )
#     ):
#         raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

#     app_config = get_app_config()

#     price = _pricing_manager.get_raw_price_for_complimentary_subscription(
#         pricing_config=app_config["pricing"],
#         pricing_category="personal",
#         subscription_plan=comp["plan"],
#         period=comp["period"],
#         tier=None,
#     )

#     user = principal.user
#     customer_id = _stripe_manager.get_stripe_id_for_user(
#         user.id, user.email, "personal"
#     )

#     _stripe_manager.create_subscription(
#         customer_id,
#         price["id"],
#         metadata={"user_id": principal.user.id, "email_address": principal.user.email},
#     )

#     _subscription_manager.revoke_complimentary_subscription_offer(principal.user.id)

#     return success()


# @router.authorized_route("/subscription/comp/deny", method=HttpMethod.POST)
# def deny_complimentary_subscription(
#     _context: RequestContext, principal: AuthenticatedPrincipal
# ):
#     existing_subscription = _subscription_manager.get_subscription(principal.user.id)
#     if existing_subscription is not None:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

#     if not _subscription_manager.get_complimentary_subscription_offer(
#         principal.user.id
#     ):
#         raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

#     _subscription_manager.revoke_complimentary_subscription_offer(principal.user.id)

#     return success()


class _CancelSubscriptionRequest(TypedDict):
    code: str
    feedback: str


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
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")
    except Exception:
        logger.exception("Error cancelling subscription for user %s", principal.user.id)
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Error cancelling subscription"
        )

    return success()


@router.authorized_route("/subscription/cancel/undo", method=HttpMethod.PUT)
def undo_cancel_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    try:
        payments_controller.resume_subscription(principal)
    except NoSubscriptionError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")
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
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")

    return success({"url": update_url})


@router.authorized_route("/subscription/payment/next", method=HttpMethod.GET)
def get_next_payment(_context: RequestContext, principal: Principal):
    try:
        next_update_price = payments_controller.get_next_update_price(principal)
    except NoSubscriptionError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")
    return success({"next": next_update_price})


# class _UpdateSubscriptionRequest(TypedDict):
#     plan: str
#     period: SubscriptionPeriod
#     confirm: bool


# @router.authorized_route("/subscription/update", method=HttpMethod.PUT)
# def update_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
#     request = trycast(_UpdateSubscriptionRequest, context.body)
#     if not request:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")

#     app_config = get_app_config()

#     if request["plan"] not in get_buyable_plan_types(app_config["pricing"], "personal"):
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Plan type is not valid")

#     existing_subscription = _subscription_manager.get_subscription(principal.user.id)

#     if not existing_subscription:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have a subscription")

#     if (next_subscription := existing_subscription.next) and (
#         next_subscription["period"]["value"] == request["period"]
#         and next_subscription["plan"]["value"] == request["plan"]
#     ):
#         raise ErrorResponse(
#             HTTPStatus.BAD_REQUEST,
#             "Selected subscription already has the same plan and period",
#         )

#     if _subscription_manager.get_subscription_card_info(principal.user.id) is None:
#         return respond(HTTPStatus.PAYMENT_REQUIRED, {"type": "payment-method-required"})

#     is_downgrade = False
#     period_downgrade = False
#     plan_downgrade = False

#     if existing_subscription.period == "annual" and request["period"] == "monthly":
#         is_downgrade = True
#         period_downgrade = True
#     if is_personal_subscription_downgrade(
#         app_config["pricing"], existing_subscription.plan, request["plan"]
#     ):
#         is_downgrade = True
#         plan_downgrade = True

#     subscription_id = _subscription_manager.get_subscription_id(principal.user.id)

#     if not subscription_id:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have subscription")

#     is_same_as_now = (
#         existing_subscription.plan == request["plan"]
#         and existing_subscription.period == request["period"]
#     )

#     if is_same_as_now:
#         if request["confirm"]:
#             _restore_subscription(subscription_id, principal)
#             return success(
#                 {
#                     "updated": True,
#                     "preview": False,
#                     "type": "restore",
#                 }
#             )
#         else:
#             return success(
#                 {
#                     "updated": False,
#                     "preview": True,
#                     "type": "restore",
#                 }
#             )

#     price_id = _pricing_manager.get_price_for_product_type_and_tier(
#         pricing_config=app_config["pricing"],
#         pricing_category="personal",
#         subscription_plan=request["plan"],
#         period=request["period"],
#         tier=existing_subscription.pricing_tier,
#     )["id"]

#     if is_downgrade:
#         if request["confirm"]:
#             _subscription_manager.prepare_subscription_downgrade(
#                 subscription_id,
#                 request["plan"],
#                 request["period"],
#                 plan_downgrade=plan_downgrade,
#                 period_downgrade=period_downgrade,
#                 new_pricing_tier=existing_subscription.pricing_tier,
#             )
#             _stripe_manager.cancel_subscription_at_period_end(subscription_id)
#             send_notification(
#                 f"User {principal.user.email} ({principal.entity_id}) has downgraded their subscription"
#             )
#             return success(
#                 {
#                     "updated": True,
#                     "preview": False,
#                     "type": "downgrade",
#                 }
#             )
#         else:
#             price = _stripe_manager.get_price(price_id)
#             return success(
#                 {
#                     "updated": False,
#                     "preview": True,
#                     "type": "downgrade",
#                     "effective_date": existing_subscription.billing_date,
#                     "total": {
#                         "amount": price["unit_amount"],
#                         "currency": price["currency"],
#                     },
#                 }
#             )

#     if request["confirm"]:
#         payment_intent_client_secret = _stripe_manager.change_subscription(
#             subscription_id, price_id
#         )
#         if not payment_intent_client_secret:
#             send_notification(
#                 f"User {principal.user.email} ({principal.entity_id}) has upgraded their subscription"
#             )
#             return success(
#                 {
#                     "updated": True,
#                     "preview": False,
#                     "type": "upgrade",
#                 }
#             )
#         send_notification(
#             f"User {principal.user.email} ({principal.entity_id}) is attempting to upgrade their subscription (may be completed in the browser)"
#         )
#         return respond(
#             HTTPStatus.PAYMENT_REQUIRED,
#             {
#                 "updated": False,
#                 "preview": False,
#                 "type": "upgrade",
#                 "payment_intent": payment_intent_client_secret,
#             },
#         )
#     else:
#         preview = _stripe_manager.preview_proration(subscription_id, price_id)
#         price = _stripe_manager.get_price(price_id)
#         credit_line = preview["lines"]["data"][0]
#         try:
#             debit_line = preview["lines"]["data"][1]
#         except IndexError:
#             debit_line = {"amount": 0}
#         return success(
#             {
#                 "updated": False,
#                 "preview": True,
#                 "type": "upgrade",
#                 "total": {
#                     "amount": price["unit_amount"],
#                     "currency": price["currency"],
#                 },
#                 "proration": {
#                     "amount": debit_line["amount"] + credit_line["amount"],
#                     "currency": preview["currency"],
#                 }
#                 # "credit": {
#                 #     "amount": credit_line["amount"],
#                 #     "currency": credit_line["currency"],
#                 # },
#                 # "debit": {
#                 #     "amount": debit_line["amount"],
#                 #     "currency": debit_line["currency"],
#                 # },
#             }
#         )


@router.authorized_route("/subscription/payment", method=HttpMethod.GET)
def get_payment_method(_context: RequestContext, principal: Principal):
    return success({"card": payments_controller.get_payment_method(principal)})


@router.authorized_route("/subscription/confirm", method=HttpMethod.GET)
def confirm_subscription(_context: RequestContext, principal: Principal):
    return success({"confirmed": payments_controller.is_subscription_active(principal)})


class PaymentReferenceIdRecord(TypedDict):
    client_reference_id: str
    user_id: str
    is_business: bool
    ttl: int
