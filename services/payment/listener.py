import json
import logging
import traceback
from typing import Any

from aws_lambda_powertools import Tracer

from shared.alerts import send_alarm
from shared.config import PricingModel, RootConfig, get_main_configuration
from shared.dynamo import DynamoAdapter
from shared.event_manager import EventManager
from shared.secret import get_typed_secret
from shared.sqs import SqsAdapter
from shared.stripe import StripeKeys, StripeManager
from shared.subscription import SubscriptionManager
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import get_effective_application_stage_name, require

from .handler import (
    checkout_session_completed,
    customer_deleted,
    invoice_paid,
    subscription_created,
    subscription_deleted,
    subscription_updated,
)
from .price import PricingManager

_EFFECTIVE_STAGE = get_effective_application_stage_name()
_STRIPE_SECRET_NAME = require("STRIPE_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
tracer = Tracer(service="PaymentListenerService")

_app_config: RootConfig = get_main_configuration()
_stripe_secret = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)
_subscription_table_adapter = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_stripe_manager = StripeManager(_stripe_secret, _subscription_table_adapter)
_subscription_manager = SubscriptionManager(_subscription_table_adapter, _app_config)
_pricing_manager = PricingManager(_stripe_manager, _EFFECTIVE_STAGE)
_event_manager = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)
)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    global _app_config  # noqa: PLW0603
    _app_config = get_main_configuration()
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_stripe_event(
                body,
                _subscription_manager,
                _stripe_manager,
                _event_manager,
                _pricing_manager,
                _app_config["pricing"],
            )
        except Exception as e:
            logger.exception("Failed to process subscription/payment event")
            logger.error(body)
            send_alarm(
                f"Failed to process Stripe payment event; exception {traceback.format_exception(None, e, e.__traceback__)}"
            )
            failures.append(record["messageId"])
            # TODO: Add alarm on DLQ size

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _handle_stripe_event(
    event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
    event_manager: EventManager,
    pricing_manager: PricingManager,
    pricing_config: PricingModel,
):
    logger.info("Received %s event", event["type"])
    if event["type"] == "customer.subscription.created":
        subscription_created.handle(
            event, subscription_manager, stripe_manager, event_manager
        )
    elif event["type"] == "customer.subscription.updated":
        subscription_updated.handle(
            event, subscription_manager, stripe_manager, event_manager
        )
    elif event["type"] == "invoice.paid":
        invoice_paid.handle(event, subscription_manager, stripe_manager)
    elif event["type"] == "customer.subscription.deleted":
        subscription_deleted.handle(
            event,
            subscription_manager,
            stripe_manager,
            event_manager,
            pricing_manager,
            pricing_config,
        )
    elif event["type"] == "customer.deleted":
        customer_deleted.handle(event, stripe_manager)
    elif event["type"] == "checkout.session.completed":
        checkout_session_completed.handle(event, subscription_manager, stripe_manager)
    else:
        logger.error("Unhandled event type %s", event["type"])
