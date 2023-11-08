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
tracer = Tracer(service="LemonsqueezyWebhookProcessor")

_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")

_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        if not _validate_message(record):
            continue
        try:
            webhook_body: dict[str, Any] = json.loads(record["body"])
        except ValueError:
            logger.exception(
                "Unable to parse a validated webhook message as JSON; body %s",
                record["body"],
            )
            failures.append(record["messageId"])
            continue
        try:
            _handle_lemonsqueezy_webhook(webhook_body)
        except Exception:
            logger.exception(
                "Unhandled exception when handling an SQS event, entire body: %s",
                record,
            )
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _validate_message(raw_message: SqsMessage):
    signature_header_attribute = raw_message["messageAttributes"].get("Signature")

    if (
        signature_header_attribute is None
        or signature_header_attribute["stringValue"].strip() == ""
    ):
        return False

    signature_header = signature_header_attribute["stringValue"]

    if not validate_hmac(
        _lemonsqueezy_secret["signing_secret"], raw_message["body"], signature_header
    ):
        return False


def _handle_lemonsqueezy_webhook(_raw_webhook: dict[str, Any]):
    pass
