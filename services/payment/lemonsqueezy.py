import json
import logging
from typing import Any

from aws_lambda_powertools import Tracer

from shared.lemonsqueezy.adapter import LemonsqueezyKeys
from shared.secret import get_typed_secret
from shared.simple_hmac import validate_hmac
from shared.types import LambdaContext, LambdaSqsEvent, SqsMessage
from shared.util import require

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
tracer = Tracer(service="PaymentWebhookProcessor")

_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")

_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    messages = event["Records"]

    failures: list[str] = []

    for message in messages:
        if not _validate_message(message):
            continue
        webhook_event_name = _get_sqs_string_message_attribute(message, "EventName")
        if webhook_event_name is None:
            logger.exception(
                "The webhook event name attribute was not found; body %s; attributes %s",
                message["body"],
                message["messageAttributes"],
            )
            failures.append(message["messageId"])
            continue
        try:
            webhook_body: dict[str, Any] = json.loads(message["body"])
        except ValueError:
            logger.exception(
                "Unable to parse a validated webhook message as JSON; body %s",
                message["body"],
            )
            failures.append(message["messageId"])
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


def _validate_message(raw_message: SqsMessage):
    message_signature = _get_sqs_string_message_attribute(raw_message, "Signature")

    return message_signature is not None and validate_hmac(
        _lemonsqueezy_secret["signing_secret"], raw_message["body"], message_signature
    )


def _get_sqs_string_message_attribute(raw_message: SqsMessage, attribute_name: str):
    attribute_data = raw_message["messageAttributes"].get(attribute_name)

    if attribute_data is None:
        return None

    string_data = attribute_data["stringValue"].strip()

    if string_data == "":
        return None

    return string_data


def _handle_lemonsqueezy_webhook(webhook_event_name: str, raw_webhook: dict[str, Any]):
    logger.error("Received a %s webhook event; %s", webhook_event_name, raw_webhook)
