# pyright: reportUnknownArgumentType=false
# pyright: reportUnknownMemberType=false

from http import HTTPStatus
import json
import logging
from typing import Any, TypedDict, cast

import boto3
from mypy_boto3_sqs import SQSClient
import requests
import stripe
from stripe import error as stripe_error

from .price import PricingManager
from shared.config import RootConfig
from shared.model import StripeKeys
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    RequestContext,
    respond,
    success,
)
from shared.secret import get_typed_secret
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


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_app_config: RootConfig
_stripe_secret = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)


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


@router.authorized_route("/subscription/prices", method=HttpMethod.GET)
def get_prices(context: RequestContext, user: User):
    price_info = PricingManager(_stripe_secret).get_user_facing_price_data(
        _app_config["pricing"]
    )
    return success(cast(dict[str, Any], price_info))


@router.authorized_route("/process-event", method=HttpMethod.POST)
def process_event(context: RequestContext, user: User):
    # try:
    event = _validate_webhook_data(context)
    # except RuntimeError:
    #     return respond_with_error(400, "Bad payload", show_exception=DEBUG)
    _enqueue_item(event)
    return respond(HTTPStatus.OK)


def _validate_webhook_data(context: RequestContext) -> dict[str, Any]:
    sig_header = context.headers.get("stripe-signature")
    if not sig_header:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing information")
    try:
        return stripe.Webhook.construct_event(
            context.raw_body, sig_header, "whsec_czN2kla1uXofw8PmOH4CTuyXFr7Wf2Sy"
        )
    except stripe_error.SignatureVerificationError:
        raise RuntimeError("Webhook payload is invalid")


def _enqueue_item(message: dict[str, Any]):
    sqs_adapter: SQSClient = boto3.client("sqs")
    sqs_adapter.send_message(
        QueueUrl=STRIPE_EVENT_QUEUE_URL,
        MessageBody=json.dumps(message),
        MessageAttributes={
            "Version": {"StringValue": "0", "DataType": "String"},
        },
    )


class PaymentReferenceIdRecord(TypedDict):
    client_reference_id: str
    user_id: str
    is_business: bool
    ttl: int
