from http import HTTPStatus
from time import time
from typing import TypedDict
import uuid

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


APP_ID = require("APP_ID")
DEBUG = require("STAGE") == "beta"
DOMAIN_NAME = require("DOMAIN_NAME")
TEMP_PAYMENT_TABLE_NAME = require("TEMP_PAYMENT_TABLE_NAME")
SECONDS_IN_AN_HOUR = 3600


stripe.api_key = get_secret("Stripe")["secret_key"]


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    return run_router(event, _build_authorized_user, ROUTES, DEBUG)


def _build_authorized_user(context: RequestContext):
    # return User("unauthorized", "unauthorized", "unauthorized", "unauthorized")
    return get_authorized_user(APP_ID, context.cookies)


def stage_new_subscription(context: RequestContext, authorized_user: User):
    # If user has personal subscription, don't allow another to be created, force an edit
    try:
        price_id = context.query_params["id"]
    except KeyError:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "No price info given", debug=DEBUG
        )
    session = _create_stripe_session(price_id, authorized_user)
    if not session:
        return respond_with_error(404, "Unknown", debug=DEBUG)
    return redirect_other(session.url)


def _create_stripe_session(price_id: str, user: User):
    # TODO: Add messaging in the URLs
    temp_reference_id = str(uuid.uuid4())
    _write_temporary_payment_reference_id(temp_reference_id, user.id)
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
    return respond(200, {"session": session, "customer": customer})


def load_portal(context: RequestContext, authorized_user: User):
    return respond(200)


ROUTES = {
    "/purchase-new-subscription": {"GET": stage_new_subscription},
    "/confirm-subscription": {"GET": finalize_subscription},
    "/subscriptions": {"GET": load_portal},
}


class PaymentReferenceIdRecord(TypedDict):
    client_reference_id: str
    user_id: str
    is_business: bool
    ttl: int
