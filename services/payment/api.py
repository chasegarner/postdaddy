# pyright: reportUnknownArgumentType=false

from hashlib import md5
from http import HTTPStatus
import json
import logging
from typing import Any, TypedDict, cast

import boto3
from mypy_boto3_sqs import SQSClient
import requests

from .price import PricingManager
from shared.config import RootConfig
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    RequestContext,
    respond,
    success,
)
from shared.secret import get_typed_secret
from shared.stripe import StripeKeys, StripeManager
from shared.subscription import SubscriptionManager
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import get_authorized_user, User
from shared.util import require


STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

IN_DEV_STAGE = STAGE != "prod"
DOMAIN_NAME = require("DOMAIN_NAME")
TEMP_PAYMENT_TABLE_NAME = require("TEMP_PAYMENT_TABLE_NAME")
SECONDS_IN_AN_HOUR = 3600
STRIPE_EVENT_QUEUE_URL = require("STRIPE_EVENT_QUEUE_URL")
UNAUTHORIZED_PATHS = frozenset(["/process-event"])
_STRIPE_SECRET_NAME = require("STRIPE_SECRET_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_app_config: RootConfig
_stripe_secret = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)
_stripe_manager = StripeManager(_stripe_secret)
_pricing_manager = PricingManager(_stripe_manager)
_subscription_manager = SubscriptionManager(
    _SUBSCRIPTION_TABLE_NAME, stripe_manager=_stripe_manager
)


def _build_user(context: RequestContext):
    return get_authorized_user(context.cookies, _USER_POOL_ID)


router = PrincipalRouter[User](_build_user, development=IN_DEV_STAGE)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    global _app_config
    _app_config = get_configuration("MainConfig")
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


def get_configuration(config: str):
    logger.info("Loading configuration")
    app = "AgentForReddit"
    env = "Main"
    url = f"http://localhost:2772/applications/{app}/environments/{env}/configurations/{config}"
    with requests.get(url, timeout=10) as response:
        logger.info("Configuration loaded")
        return response.json()


@router.route("/subscription/prices", method=HttpMethod.GET)
def get_prices(context: RequestContext):
    price_info = _pricing_manager.get_user_facing_price_data(_app_config["pricing"])
    return success(cast(dict[str, Any], {"subscriptions": price_info}))


# @require_verified_email?
@router.authorized_route("/subscription/initiate", method=HttpMethod.POST)
def initiate_subscription(context: RequestContext, user: User):
    # if user has personal subscription
    # disallow this
    try:
        tier = context.body["tier"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "no tier")

    try:
        period = context.body["period"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "no period")

    price_id = _pricing_manager.get_price_id_for_product_types(
        pricing_config=_app_config["pricing"], subscription_type=tier, period=period
    )

    customer_id = _subscription_manager.get_stripe_id_for_user(user.id, user.email)

    # TODO: Make a temporary subscription row in Dynamo (with TTL) to avoid poluting Stripe with incomplete subscriptions
    subscription_info = _stripe_manager.create_subscription(
        customer_id,
        price_id,
        metadata={"user_id": user.id},
    )

    return success(subscription_info)


@router.authorized_route("/subscription/cancel", method=HttpMethod.PUT)
def cancel_subscription(context: RequestContext, user: User):
    _subscription_manager.cancel_subscription(user.id)
    return success()


@router.authorized_route("/subscription/cancel/undo", method=HttpMethod.PUT)
def undo_cancel_subscription(context: RequestContext, user: User):
    _subscription_manager.undo_cancel_subscription(user.id)
    return success()


@router.authorized_route("/subscription/payment/change", method=HttpMethod.GET)
def initiate_change_payment_method(context: RequestContext, user: User):
    if ":8081" in DOMAIN_NAME:
        scheme = "http"
    else:
        scheme = "https"
    customer_id = _subscription_manager.get_stripe_id_for_user(user.id, user.email)
    subscription_id = _subscription_manager.get_stripe_subscription_id(user.id)
    if not subscription_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "User doesn't have subscription")
    session_id = _stripe_manager.construct_update_payment_method_session(
        customer_id=customer_id,
        subscription_id=subscription_id,
        success_url=f"{scheme}://app.{DOMAIN_NAME}/settings/subscription?payment_updated=true",
        cancel_url=f"{scheme}://app.{DOMAIN_NAME}/settings/subscription",
    )
    return success({"session_id": session_id})


@router.route("/process-event", method=HttpMethod.POST)
def process_event(context: RequestContext):
    event = _validate_webhook_data(context)
    _enqueue_item(event)
    return respond(HTTPStatus.OK)


def _validate_webhook_data(context: RequestContext) -> dict[str, Any]:
    sig_header = context.headers.get("stripe-signature")
    if not sig_header:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing information")
    return _stripe_manager.construct_event(context.raw_body, sig_header)


def _enqueue_item(message: dict[str, Any]):
    serialized_message = json.dumps(message)

    deduplication_id = md5(serialized_message.encode("utf-8")).hexdigest()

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
