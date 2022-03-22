import json
import logging
from typing import Any

from shared.types import LambdaContext, LambdaSqsEvent


logger = logging.getLogger(__name__)


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        # queue_attributes = record["attributes"]
        # message_attributes = record["messageAttributes"]
        try:
            _handle_stripe_event(body)
        except Exception:
            logger.exception("Failed to process subscription/payment event")
            failures.append(record["messageId"])
            # TODO: Add alarm on DLQ size

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _handle_stripe_event(event: dict[str, Any]):
    if event["type"] == "customer.subscription.created":
        subscription = event["data"]["object"]
    elif event["type"] == "customer.subscription.deleted":
        subscription = event["data"]["object"]
    elif event["type"] == "customer.subscription.updated":
        subscription = event["data"]["object"]
    elif event["type"] == "invoice.paid":
        invoice = event["data"]["object"]
    elif event["type"] == "invoice.payment_failed":
        invoice = event["data"]["object"]
    elif event["type"] == "invoice.upcoming":
        invoice = event["data"]["object"]
    # ... handle other event types
    else:
        print(f'Unhandled event type {event["type"]}')
