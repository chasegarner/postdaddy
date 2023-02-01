import json
import logging
from typing import Any

from aws_lambda_powertools import Tracer

from .handler import (
    checkout_session_completed,
    customer_deleted,
    invoice_paid,
    subscription_deleted,
    subscription_updated,
)
from shared.dynamo import DynamoAdapter
from shared.secret import get_typed_secret
from shared.stripe import StripeKeys, StripeManager
from shared.subscription import SubscriptionManager
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


_STRIPE_SECRET_NAME = require("STRIPE_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
tracer = Tracer(service="PaymentListenerService")

_stripe_secret = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)
_subscription_table_adapter = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_stripe_manager = StripeManager(_stripe_secret, _subscription_table_adapter)
_subscription_manager = SubscriptionManager(_subscription_table_adapter)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_stripe_event(body, _subscription_manager, _stripe_manager)
        except Exception:
            logger.exception("Failed to process subscription/payment event")
            failures.append(record["messageId"])
            # TODO: Add alarm on DLQ size

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _handle_stripe_event(
    event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    if event["type"] == "customer.subscription.updated":
        logger.info("Received subscription.updated event")
        subscription_updated.handle(event, subscription_manager, stripe_manager)
    elif event["type"] == "invoice.paid":
        logger.info("Received invoice.paid event")
        invoice_paid.handle(event, subscription_manager, stripe_manager)
    elif event["type"] == "customer.subscription.deleted":
        logger.info("Received a subscription.deleted event")
        subscription_deleted.handle(event, subscription_manager, stripe_manager)
    elif event["type"] == "customer.deleted":
        customer_deleted.handle(event, stripe_manager)
    elif event["type"] == "checkout.session.completed":
        checkout_session_completed.handle(event, subscription_manager, stripe_manager)
    else:
        logger.error("Unhandled event type %s", event["type"])
