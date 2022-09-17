# pyright: reportUnknownArgumentType=false
# pyright: reportUnknownMemberType=false

from http import HTTPStatus
import json
import logging
from time import time
from typing import Any, TypedDict

import boto3
from mypy_boto3_sqs import SQSClient
import stripe
from stripe import error as stripe_error

from shared.dynamo import DynamoAdapter
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    redirect_other,
    RequestContext,
    respond,
)
from shared.secret import get_secret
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
_USER_POOL_ID = require("USER_POOL_ID")


stripe.api_key = get_secret("Stripe")["secret_key"]


logger = logging.getLogger(__name__)


def _build_user(context: RequestContext):
    return get_authorized_user(context.cookies, _USER_POOL_ID)


router = PrincipalRouter[User](_build_user, development=IN_DEV_STAGE)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


@router.authorized_route("/purchase-new-subscription", method=HttpMethod.GET)
def stage_new_subscription(context: RequestContext, user: User):
    # If user has personal subscription, don't allow another to be created, force an edit
    try:
        price_id = context.query_params["id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "No price info given")
    session = _create_stripe_session(price_id, user)
    if not session:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Unknown")
    return redirect_other(session.url)


def _create_stripe_session(price_id: str, user: User):
    # TODO: Add messaging in the URLs
    # temp_reference_id = str(uuid.uuid4())
    # _write_temporary_payment_reference_id(temp_reference_id, user.id)
    try:
        return stripe.checkout.Session.create(
            success_url=f"https://payments.{DOMAIN_NAME}/v1/confirm-subscription?session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"https://app.{DOMAIN_NAME}",
            mode="subscription",
            line_items=[
                {
                    "price": price_id,
                    "quantity": 1,
                }
            ],
            expires_at=int(time()) + SECONDS_IN_AN_HOUR,
            customer_email=user.email,
            subscription_data={"metadata": {"principal_id": user.id}},
        )
    except stripe_error.InvalidRequestError:
        return None


def _write_temporary_payment_reference_id(client_reference_id: str, user_id: str):
    adapter = DynamoAdapter(TEMP_PAYMENT_TABLE_NAME)
    record: PaymentReferenceIdRecord = {
        "client_reference_id": client_reference_id,
        "user_id": user_id,
        "is_business": False,
        "ttl": int(time()) + SECONDS_IN_AN_HOUR + 60,
    }
    adapter.write(record)


@router.authorized_route("/confirm-subscription", method=HttpMethod.GET)
def finalize_subscription(context: RequestContext, user: User):
    session = stripe.checkout.Session.retrieve(context.query_params["session_id"])
    customer = stripe.Customer.retrieve(session.customer)
    return respond(HTTPStatus.OK, {"session": session, "customer": customer})


@router.authorized_route("/subscriptions", method=HttpMethod.GET)
def load_portal(context: RequestContext, user: User):
    return respond(HTTPStatus.OK)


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
