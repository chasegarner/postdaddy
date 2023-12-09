import json
import logging
from typing import Any

from aws_lambda_powertools import Tracer

from payment.new_handler import subscription_created, subscription_updated
from shared.config import ConfigGetter
from shared.dynamo import DynamoAdapter
from shared.environment import require
from shared.event_manager import EventManager
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.metrics import use_metrics
from shared.secret import get_typed_secret
from shared.simple_hmac import validate_hmac
from shared.sqs import SqsAdapter
from shared.subscription import SubscriptionManager
from shared.types import LambdaContext, LambdaSqsEvent, SqsMessage

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
tracer = Tracer(service="PaymentWebhookProcessor")

_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")
_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_APP_CONFIG_BUCKET = require("APP_CONFIG_BUCKET")
_PAYMENT_WEBHOOK_DLQ_URL = require("PAYMENT_WEBHOOK_DLQ_URL")
_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)
_subscriptions_table_adapter = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_lemonsqueezy_adapter = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
        metrics_generator=use_metrics,
    ),
    _subscriptions_table_adapter,
)
_get_app_config = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_subscription_manager = SubscriptionManager(
    _subscriptions_table_adapter, _get_app_config
)
_event_manager = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL),
    DynamoAdapter(_EVENT_TABLE_NAME),
)
_dlq_adapter = SqsAdapter(_PAYMENT_WEBHOOK_DLQ_URL)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    messages = event["Records"]

    failures: list[str] = []

    for message in messages:
        if not _validate_message(message):
            logger.warning(
                "Received an invalid or malicious webhook; payload: %s", message["body"]
            )
            _send_to_dlq_immediately(message, "validation_failed")
            continue
        webhook_event_name = _get_sqs_string_message_attribute(message, "EventName")
        if webhook_event_name is None:
            logger.error(
                "The webhook event name was not mapped to a message attribute; body %s; attributes %s",
                message["body"],
                message["messageAttributes"],
            )
            _send_to_dlq_immediately(message, "event_name_not_mapped")
            continue
        try:
            webhook_body: dict[str, Any] = json.loads(message["body"])
        except ValueError:
            logger.exception(
                "Unable to parse a validated webhook message as JSON; body %s",
                message["body"],
            )
            _send_to_dlq_immediately(message, "bad_json")
            continue
        try:
            _handle_lemonsqueezy_webhook(webhook_event_name, webhook_body)
        except Exception:
            logger.exception(
                "Unhandled exception when handling an SQS event, entire body: %s",
                message,
            )
            failures.append(message["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _send_to_dlq_immediately(message: SqsMessage, reason: str):
    _dlq_adapter.forward_message(
        message,
        additional_attributes={
            "_ErrorContext": {
                "DataType": "String",
                "StringValue": reason,
            }
        },
    )


def _validate_message(raw_message: SqsMessage):
    message_signature = _get_sqs_string_message_attribute(raw_message, "Signature")

    return message_signature is not None and validate_hmac(
        _lemonsqueezy_secret["signing_secret"], raw_message["body"], message_signature
    )


def _get_sqs_string_message_attribute(raw_message: SqsMessage, attribute_name: str):
    attribute_data = raw_message["messageAttributes"].get(attribute_name)

    if attribute_data is None:
        return None

    string_data = attribute_data.get("stringValue")

    if string_data is None or string_data.strip() == "":
        return None

    return string_data


def _handle_lemonsqueezy_webhook(webhook_event_name: str, raw_webhook: dict[str, Any]):
    logger.info("Received a %s webhook event; %s", webhook_event_name, raw_webhook)
    match webhook_event_name:
        case "subscription_created":
            subscription_created.handle(
                raw_webhook,
                _lemonsqueezy_adapter,
                _subscription_manager,
                _event_manager,
                _get_app_config(),
            )
        case "subscription_updated":
            subscription_updated.handle(
                raw_webhook,
                _subscription_manager,
                _lemonsqueezy_adapter,
                _event_manager,
                _get_app_config(),
            )
        case _:
            logger.critical(
                "No handler configured for webhook type %s", webhook_event_name
            )
