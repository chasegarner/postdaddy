from http import HTTPStatus
import json
from time import time
from typing import Any, TypedDict
import uuid

import boto3
from mypy_boto3_sqs import SQSClient
import stripe
from stripe import error as stripe_error

from shared.dynamo import DynamoAdapter
from shared.routing import (
    redirect_other,
    RequestContext,
    respond,
    respond_with_error,
    run_router,
)
from shared.secret import get_secret
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import get_authorized_user, User
from shared.util import require


STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

DEBUG = STAGE != "prod"
DOMAIN_NAME = require("DOMAIN_NAME")
TEMP_PAYMENT_TABLE_NAME = require("TEMP_PAYMENT_TABLE_NAME")
SECONDS_IN_AN_HOUR = 3600
STRIPE_EVENT_QUEUE_URL = require("STRIPE_EVENT_QUEUE_URL")
UNAUTHORIZED_PATHS = frozenset(["/process-event"])


stripe.api_key = get_secret("Stripe")["secret_key"]


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    return run_router(event, _build_authorized_user, ROUTES, STAGE == "dev")


def _build_authorized_user(context: RequestContext):
    if context.path not in UNAUTHORIZED_PATHS:
        return get_authorized_user(context.cookies)
    else:
        return User("unauthorized", "unauthorized", "unauthorized", "unauthorized")


def stage_new_subscription(context: RequestContext, authorized_user: User):
    # If user has personal subscription, don't allow another to be created, force an edit
    try:
        price_id = context.query_params["id"]
    except KeyError:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "No price info given", show_exception=DEBUG
        )
    session = _create_stripe_session(price_id, authorized_user)
    if not session:
        return respond_with_error(HTTPStatus.NOT_FOUND, "Unknown", show_exception=DEBUG)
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


def finalize_subscription(context: RequestContext, authorized_user: User):
    session = stripe.checkout.Session.retrieve(context.query_params["session_id"])
    customer = stripe.Customer.retrieve(session.customer)
    return respond(HTTPStatus.OK, {"session": session, "customer": customer})


def load_portal(context: RequestContext, authorized_user: User):
    return respond(HTTPStatus.OK)


def process_event(context: RequestContext, authorized_user: User):
    # try:
    event = _validate_webhook_data(context)
    # except RuntimeError:
    #     return respond_with_error(400, "Bad payload", show_exception=DEBUG)
    _enqueue_item(event)
    return respond(HTTPStatus.OK)


def _validate_webhook_data(context: RequestContext) -> dict[str, Any]:
    sig_header = context.headers.get("stripe-signature")
    try:
        return stripe.Webhook.construct_event(
            context.raw_body, sig_header, "whsec_czN2kla1uXofw8PmOH4CTuyXFr7Wf2Sy"
        )
    except stripe_error.SignatureVerificationError:
        raise RuntimeError("Webhook payload is invalid")


def _enqueue_item(message: dict[str, Any]):
    sqs_adapter: SQSClient = boto3.client("sqs")  # type: ignore
    sqs_adapter.send_message(
        QueueUrl=STRIPE_EVENT_QUEUE_URL,
        MessageBody=json.dumps(message),
        MessageAttributes={
            "Version": {"StringValue": "0", "DataType": "String"},
        },
    )


ROUTES = {
    "/purchase-new-subscription": {"GET": stage_new_subscription},
    "/confirm-subscription": {"GET": finalize_subscription},
    "/subscriptions": {"GET": load_portal},
    "/process-event": {"POST": process_event},
}


class PaymentReferenceIdRecord(TypedDict):
    client_reference_id: str
    user_id: str
    is_business: bool
    ttl: int
