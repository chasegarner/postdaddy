# pyright: reportUnknownArgumentType=false

from hashlib import md5
from http import HTTPStatus
import json
import logging
from typing import Any, Literal, TypedDict, cast

from aws_lambda_powertools import Tracer
import boto3
from mypy_boto3_sqs import SQSClient

from payment.churn import ChurnCode, ChurnTracker
from shared.alerts import send_notification
from shared.cognito import HighLevelCognitoClient
from shared.common_routing import make_user_principal_builder
from shared.config import (
    RootConfig,
    get_buyable_plan_types,
    get_main_configuration,
    is_personal_subscription_downgrade,
)
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.event_manager import EventManager
from shared.events.account import ConversionConsideredEvent
from shared.events.model import EventType
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    RequestContext,
    respond,
    success,
)
from shared.secret import get_typed_secret
from shared.sqs import SqsAdapter
from shared.stripe import StripeKeys, StripeManager
from shared.subscription import SubscriptionManager, SubscriptionPeriod
from shared.tc import trycast
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import NativeUserManager, ReadOnlyUserManager
from shared.util import get_iso_time_string, require

from .price import PricingManager

STAGE = require("STAGE")

if STAGE == "localstack":
    boto3.setup_default_session(region_name="us-west-2")


IN_DEV_STAGE = STAGE != "prod"
DOMAIN_NAME = require("DOMAIN_NAME")
TEMP_PAYMENT_TABLE_NAME = require("TEMP_PAYMENT_TABLE_NAME")
SECONDS_IN_AN_HOUR = 3600
STRIPE_EVENT_QUEUE_URL = require("STRIPE_EVENT_QUEUE_URL")
UNAUTHORIZED_PATHS = frozenset(["/process-event"])
_STRIPE_SECRET_NAME = require("STRIPE_SECRET_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_CHURN_TABLE_NAME = require("CHURN_TABLE_NAME")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
tracer = Tracer(service="PaymentService")

_app_config: RootConfig = get_main_configuration()
_email_sender = EmailSender(DOMAIN_NAME)
_stripe_secret = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)
_subscription_table_adapter = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_stripe_manager = StripeManager(_stripe_secret, _subscription_table_adapter)
_pricing_manager = PricingManager(_stripe_manager)
_subscription_manager = SubscriptionManager(
    _subscription_table_adapter,
)
_user_manager = ReadOnlyUserManager(
    NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME)),
    HighLevelCognitoClient(_USER_POOL_ID),
)
_churn_tracker = ChurnTracker(DynamoAdapter(_CHURN_TABLE_NAME), _subscription_manager)
_event_manager = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)
)
router = PrincipalRouter(
    make_user_principal_builder(_user_manager), development=IN_DEV_STAGE
)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    global _app_config  # noqa: PLW0603
    _app_config = get_main_configuration()
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


@router.route("/public/subscription/prices", method=HttpMethod.GET)
def get_prices(_context: RequestContext):
    price_info = _pricing_manager.get_public_plan_user_facing_price_data(
        _app_config["pricing"], category="personal"
    )
    filtered_plans = {
        plan_type: plan_features
        for plan_type, plan_features in _app_config["limits"]["personal"].items()
        if plan_type in price_info["prices"]["annual"]
    }
    return success(
        cast(
            dict[str, Any],
            {"subscriptions": {**price_info, "features": filtered_plans}},
        )
    )


@router.authorized_route("/subscription/update/prices", method=HttpMethod.GET)
def get_prices_for_user(_context: RequestContext, principal: Principal):
    subscription = _subscription_manager.get_subscription(principal.user.id)
    if subscription is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User does not have a subscription")
    price_info, buyable_caveat = _pricing_manager.get_personal_user_upgrade_pricing(
        _app_config["pricing"], subscription.plan, subscription.pricing_tier
    )
    filtered_plans = {
        plan_type: plan_features
        for plan_type, plan_features in _app_config["limits"]["personal"].items()
        if plan_type in price_info["prices"]["annual"]
    }
    return success(
        cast(
            dict[str, Any],
            {
                "subscriptions": {**price_info, "features": filtered_plans},
                "caveat": buyable_caveat,
            },
        )
    )


class _InitiateSubscriptionRequest(TypedDict):
    plan: str
    period: SubscriptionPeriod


@router.authorized_route("/subscription/initiate", method=HttpMethod.POST)
def initiate_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_InitiateSubscriptionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid subscription request")

    if request["plan"] not in get_buyable_plan_types(
        _app_config["pricing"], "personal"
    ):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Plan type is not valid")

    existing_subscription = _subscription_manager.get_subscription(principal.user.id)
    if existing_subscription is not None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    (
        normal_price,
        sale_price,
    ) = _pricing_manager.get_price_and_sale_price_for_product_types(
        pricing_config=_app_config["pricing"],
        pricing_category="personal",
        subscription_plan=request["plan"],
        period=request["period"],
    )

    user = principal.user
    customer_id = _stripe_manager.get_stripe_id_for_user(
        user.id, user.email, "personal"
    )

    subscription_info = _stripe_manager.create_subscription(
        customer_id,
        normal_price["id"] if not sale_price else sale_price["id"],
        metadata={"user_id": principal.user.id, "email_address": principal.user.email},
    )

    data: dict[str, Any] = {
        **subscription_info,
        "features": _app_config["limits"]["personal"][request["plan"]],
        "price": {
            "amount": normal_price["unit_amount"],
            "currency": normal_price["currency"],
        },
    }

    if sale_price:
        data["percent_off"] = 1 - (
            sale_price["unit_amount"] / normal_price["unit_amount"]
        )
        data["sale_price"] = {
            "amount": sale_price["unit_amount"],
            "currency": sale_price["currency"],
        }

    event: ConversionConsideredEvent = {
        "event_type": EventType.CONVERSION_CONSIDERED,
        "payload": {"timestamp": get_iso_time_string()},
    }

    _event_manager.run_event(user.id, event)

    return success(data)


class _GrantComplimentarySubscriptionOfferRequest(TypedDict):
    email: str
    plan: Literal["basic", "standard", "premium"]
    period: SubscriptionPeriod


@router.authorized_route("/subscription/comp/grant", method=HttpMethod.POST)
def grant_complimentary_subscription_offer(
    context: RequestContext, principal: AuthenticatedPrincipal
):
    if not principal.user.admin:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unauthorized")

    request = trycast(_GrantComplimentarySubscriptionOfferRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

    if request["email"].strip() == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    # TODO: Need ability to index on email address on users table
    user = _user_manager.get_user_by_email_address(request["email"])

    if not user:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, f"No user with email address \"{request['email']}\""
        )

    existing_offer = _subscription_manager.get_complimentary_subscription_offer(user.id)

    if existing_offer:
        raise ErrorResponse(
            HTTPStatus.CONFLICT, "An offer has already been granted to the user"
        )

    _subscription_manager.write_complimentary_subscription_offer(
        user.id, request["plan"], request["period"]
    )
    _email_sender.send_email(
        "Notification",
        principal.user.email,
        "Complimentary Subscription Offer",
        f"You've received a free subscription offer for PostDaddy! Accept or deny the offer here: https://app.{DOMAIN_NAME}/settings/subscription",
    )

    return success()


class _RevokeComplimentarySubscriptionOfferRequest(TypedDict):
    email: str


@router.authorized_route("/subscription/comp", method=HttpMethod.DELETE)
def revoke_complimentary_subscription_offer(
    context: RequestContext, principal: AuthenticatedPrincipal
):
    if not principal.user.admin:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unauthorized")

    request = trycast(_RevokeComplimentarySubscriptionOfferRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

    if request["email"].strip() == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    user = _user_manager.get_user_by_email_address(request["email"])

    if not user:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, f"No user with email address \"{request['email']}\""
        )

    _subscription_manager.revoke_complimentary_subscription_offer(
        user.id,
    )

    return success()


@router.authorized_route("/subscription/comp", method=HttpMethod.GET)
def get_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    existing_subscription = _subscription_manager.get_subscription(principal.user.id)
    if existing_subscription is not None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    if not (
        comp := _subscription_manager.get_complimentary_subscription_offer(
            principal.user.id
        )
    ):
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

    price = _pricing_manager.get_price_for_product_type_and_tier(
        pricing_config=_app_config["pricing"],
        pricing_category="personal",
        subscription_plan=comp["plan"],
        period=comp["period"],
        tier=None,
    )

    return success(
        {
            "subscription": {
                "plan": comp["plan"],
                "period": comp["period"],
                "features": _app_config["limits"]["personal"][comp["plan"]],
            },
            "normal_price": price,
        }
    )


@router.authorized_route("/subscription/comp/accept", method=HttpMethod.POST)
def accept_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    existing_subscription = _subscription_manager.get_subscription(principal.user.id)
    if existing_subscription is not None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    if not (
        comp := _subscription_manager.get_complimentary_subscription_offer(
            principal.user.id
        )
    ):
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

    price = _pricing_manager.get_stripe_price_for_complimentary_subscription(
        pricing_config=_app_config["pricing"],
        pricing_category="personal",
        subscription_plan=comp["plan"],
        period=comp["period"],
        tier=None,
    )

    user = principal.user
    customer_id = _stripe_manager.get_stripe_id_for_user(
        user.id, user.email, "personal"
    )

    _stripe_manager.create_subscription(
        customer_id,
        price["id"],
        metadata={"user_id": principal.user.id, "email_address": principal.user.email},
    )

    _subscription_manager.revoke_complimentary_subscription_offer(principal.user.id)

    return success()


@router.authorized_route("/subscription/comp/deny", method=HttpMethod.POST)
def deny_complimentary_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    existing_subscription = _subscription_manager.get_subscription(principal.user.id)
    if existing_subscription is not None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User already has a subscription")

    if not _subscription_manager.get_complimentary_subscription_offer(
        principal.user.id
    ):
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Unavailable")

    _subscription_manager.revoke_complimentary_subscription_offer(principal.user.id)

    return success()


class _CancelSubscriptionRequest(TypedDict):
    code: str
    feedback: str


@router.authorized_route("/subscription/cancel", method=HttpMethod.PUT)
def cancel_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    subscription_id = _subscription_manager.get_stripe_subscription_id(
        principal.user.id
    )

    if not subscription_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")

    request = trycast(_CancelSubscriptionRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing feedback data")

    try:
        churn_code = ChurnCode(request["code"])
    except ValueError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad churn code")

    try:
        _stripe_manager.cancel_subscription_at_period_end(subscription_id)
    except:
        logger.exception("Error cancelling subscription for user %s", principal.user.id)
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Error cancelling subscription"
        )

    _subscription_manager.cancel_subscription(subscription_id)
    _churn_tracker.record_churn_record(
        principal.entity_id, "personal", churn_code, request["feedback"]
    )

    send_notification(
        f"User {principal.user.email} ({principal.entity_id}) canceled their subscription"
    )

    return success()


@router.authorized_route("/subscription/cancel/undo", method=HttpMethod.PUT)
def undo_cancel_subscription(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    subscription_id = _subscription_manager.get_stripe_subscription_id(
        principal.user.id
    )

    if not subscription_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User has no subscription")

    _restore_subscription(subscription_id, principal)

    return success()


def _restore_subscription(subscription_id: str, principal: AuthenticatedPrincipal):
    try:
        _stripe_manager.undo_subscription_cancellation(subscription_id)
    except:
        logger.exception("Error restoring subscription for user %s", principal.user.id)
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Error restoring subscription"
        )

    _subscription_manager.restore_subscription(subscription_id)
    _churn_tracker.nullify_churn_record(principal.entity_id)

    send_notification(
        f"User {principal.user.email} ({principal.entity_id}) restored their subscription"
    )


@router.authorized_route("/subscription/payment/change", method=HttpMethod.GET)
def initiate_change_payment_method(
    _context: RequestContext, principal: AuthenticatedPrincipal
):
    if ":8081" in DOMAIN_NAME:
        scheme = "http"
    else:
        scheme = "https"

    user = principal.user
    customer_id = _stripe_manager.get_stripe_id_for_user(
        user.id, user.email, "personal"
    )
    subscription_id = _subscription_manager.get_stripe_subscription_id(
        principal.user.id
    )
    if not subscription_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have subscription")
    session_id = _stripe_manager.construct_update_payment_method_session(
        customer_id=customer_id,
        subscription_id=subscription_id,
        success_url=f"{scheme}://app.{DOMAIN_NAME}/settings/subscription?payment_updated=true",
        cancel_url=f"{scheme}://app.{DOMAIN_NAME}/settings/subscription",
    )
    return success({"session_id": session_id})


@router.authorized_route("/subscription/payment/next", method=HttpMethod.GET)
def get_next_payment(_context: RequestContext, principal: Principal):
    subscription = _subscription_manager.get_subscription(principal.user.id)
    if not subscription:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have a subscription")
    if (next_update := subscription.next) is None:
        return success({"next": None})
    if subscription.comp:
        price_func = _pricing_manager.get_complimentary_price_for_tier
    else:
        price_func = _pricing_manager.get_price_for_product_type_and_tier
    price = price_func(
        pricing_config=_app_config["pricing"],
        pricing_category="personal",
        subscription_plan=next_update["plan"]["value"],
        period=next_update["period"]["value"],
        tier=next_update.get("pricing_tier"),
    )
    return success({"next": price})


class _UpdateSubscriptionRequest(TypedDict):
    plan: str
    period: SubscriptionPeriod
    confirm: bool


@router.authorized_route("/subscription/update", method=HttpMethod.PUT)
def update_subscription(context: RequestContext, principal: AuthenticatedPrincipal):
    request = trycast(_UpdateSubscriptionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")

    if request["plan"] not in get_buyable_plan_types(
        _app_config["pricing"], "personal"
    ):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Plan type is not valid")

    existing_subscription = _subscription_manager.get_subscription(principal.user.id)

    if not existing_subscription:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have a subscription")

    if (next_subscription := existing_subscription.next) and (
        next_subscription["period"]["value"] == request["period"]
        and next_subscription["plan"]["value"] == request["plan"]
    ):
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "Selected subscription already has the same plan and period",
        )

    if _subscription_manager.get_subscription_card_info(principal.user.id) is None:
        return respond(HTTPStatus.PAYMENT_REQUIRED, {"type": "payment-method-required"})

    is_downgrade = False
    period_downgrade = False
    plan_downgrade = False

    if existing_subscription.period == "annual" and request["period"] == "monthly":
        is_downgrade = True
        period_downgrade = True
    if is_personal_subscription_downgrade(
        _app_config["pricing"], existing_subscription.plan, request["plan"]
    ):
        is_downgrade = True
        plan_downgrade = True

    subscription_id = _subscription_manager.get_stripe_subscription_id(
        principal.user.id
    )

    if not subscription_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have subscription")

    is_same_as_now = (
        existing_subscription.plan == request["plan"]
        and existing_subscription.period == request["period"]
    )

    if is_same_as_now:
        if request["confirm"]:
            _restore_subscription(subscription_id, principal)
            return success(
                {
                    "updated": True,
                    "preview": False,
                    "type": "restore",
                }
            )
        else:
            return success(
                {
                    "updated": False,
                    "preview": True,
                    "type": "restore",
                }
            )

    price_id = _pricing_manager.get_price_id_for_product_type_and_tier(
        pricing_config=_app_config["pricing"],
        pricing_category="personal",
        subscription_plan=request["plan"],
        period=request["period"],
        tier=existing_subscription.pricing_tier,
    )

    if is_downgrade:
        if request["confirm"]:
            _subscription_manager.prepare_subscription_downgrade(
                subscription_id,
                request["plan"],
                request["period"],
                plan_downgrade=plan_downgrade,
                period_downgrade=period_downgrade,
                new_pricing_tier=existing_subscription.pricing_tier,
            )
            _stripe_manager.cancel_subscription_at_period_end(subscription_id)
            send_notification(
                f"User {principal.user.email} ({principal.entity_id}) has downgraded their subscription"
            )
            return success(
                {
                    "updated": True,
                    "preview": False,
                    "type": "downgrade",
                }
            )
        else:
            price = _stripe_manager.get_price(price_id)
            return success(
                {
                    "updated": False,
                    "preview": True,
                    "type": "downgrade",
                    "effective_date": existing_subscription.billing_date,
                    "total": {
                        "amount": price["unit_amount"],
                        "currency": price["currency"],
                    },
                }
            )

    if request["confirm"]:
        payment_intent_client_secret = _stripe_manager.change_subscription(
            subscription_id, price_id
        )
        if not payment_intent_client_secret:
            send_notification(
                f"User {principal.user.email} ({principal.entity_id}) has upgraded their subscription"
            )
            return success(
                {
                    "updated": True,
                    "preview": False,
                    "type": "upgrade",
                }
            )
        send_notification(
            f"User {principal.user.email} ({principal.entity_id}) is attempting to upgrade their subscription (may be completed in the browser)"
        )
        return respond(
            HTTPStatus.PAYMENT_REQUIRED,
            {
                "updated": False,
                "preview": False,
                "type": "upgrade",
                "payment_intent": payment_intent_client_secret,
            },
        )
    else:
        preview = _stripe_manager.preview_proration(subscription_id, price_id)
        price = _stripe_manager.get_price(price_id)
        credit_line = preview["lines"]["data"][0]
        try:
            debit_line = preview["lines"]["data"][1]
        except IndexError:
            debit_line = {"amount": 0}
        return success(
            {
                "updated": False,
                "preview": True,
                "type": "upgrade",
                "total": {
                    "amount": price["unit_amount"],
                    "currency": price["currency"],
                },
                "proration": {
                    "amount": debit_line["amount"] + credit_line["amount"],
                    "currency": preview["currency"],
                }
                # "credit": {
                #     "amount": credit_line["amount"],
                #     "currency": credit_line["currency"],
                # },
                # "debit": {
                #     "amount": debit_line["amount"],
                #     "currency": debit_line["currency"],
                # },
            }
        )


@router.authorized_route("/subscription/payment", method=HttpMethod.GET)
def get_payment_method(_context: RequestContext, principal: Principal):
    card_info = _subscription_manager.get_subscription_card_info(principal.user.id)
    if not card_info:
        return success({"card": None})
    return success({"card": card_info})


@router.authorized_route("/subscription/confirm", method=HttpMethod.GET)
def confirm_subscription(_context: RequestContext, principal: Principal):
    existing_subscription = _subscription_manager.get_subscription(principal.user.id)
    return success({"confirmed": existing_subscription is not None})


@router.route("/stripe", method=HttpMethod.POST)
def process_event(context: RequestContext):
    event = _validate_webhook_data(context)
    _enqueue_item(event)
    return success()


def _validate_webhook_data(context: RequestContext) -> dict[str, Any]:
    sig_header = context.headers.get("stripe-signature")
    if not sig_header:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing information")
    return _stripe_manager.construct_event(context.raw_body, sig_header)


def _enqueue_item(message: dict[str, Any]):
    serialized_message = json.dumps(message)

    deduplication_id = md5(serialized_message.encode("utf-8")).hexdigest()  # noqa: S324

    sqs_adapter: SQSClient = boto3.client("sqs")  # type: ignore
    sqs_adapter.send_message(
        QueueUrl=STRIPE_EVENT_QUEUE_URL,
        MessageBody=serialized_message,
        MessageAttributes={
            "Version": {"StringValue": "0", "DataType": "String"},
        },
        MessageDeduplicationId=deduplication_id,
        MessageGroupId="default",
    )


class PaymentReferenceIdRecord(TypedDict):
    client_reference_id: str
    user_id: str
    is_business: bool
    ttl: int
