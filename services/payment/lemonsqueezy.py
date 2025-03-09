import json
import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict

from aws_lambda_powertools import Tracer

from payment.new_handler import subscription_created, subscription_updated
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent, SqsMessage
from shared.aws.secret import get_typed_secret
from shared.aws.sqs import SqsAdapter
from shared.config import ConfigGetter
from shared.environment import require
from shared.event_manager import EventManager
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.metrics import MetricConstants, use_metrics
from shared.simple_hmac import validate_hmac
from shared.subscription import SubscriptionManager

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)

logging.getLogger("aws_embedded_metrics").setLevel(logging.WARNING)
logging.getLogger("aws_xray_sdk").setLevel(logging.ERROR)
logging.getLogger("botocore.credentials").setLevel(logging.WARNING)
logging.getLogger("codeguru_profiler_agent").setLevel(logging.WARNING)

tracer: Final = Tracer(service="PaymentWebhookProcessor")

_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_LEMONSQUEEZY_SECRET_NAME: Final = require("LEMONSQUEEZY_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
_PAYMENT_WEBHOOK_DLQ_URL: Final = require("PAYMENT_WEBHOOK_DLQ_URL")
_lemonsqueezy_secret: Final = get_typed_secret(
    _LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys
)
_subscriptions_table_adapter: Final = DynamoAdapter(_SUBSCRIPTION_TABLE_NAME)
_lemonsqueezy_adapter: Final = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
        metrics_generator=use_metrics,
    ),
    _subscriptions_table_adapter,
)
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_subscription_manager: Final = SubscriptionManager(
    _subscriptions_table_adapter, _get_app_config
)
_event_manager: Final = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL),
    DynamoAdapter(_EVENT_TABLE_NAME),
)
_dlq_adapter: Final = SqsAdapter(_PAYMENT_WEBHOOK_DLQ_URL)


class _WebhookData(TypedDict):
    name: ReadOnly[str]
    body: ReadOnly[dict[str, Any]]


class _ValidationSuccess(TypedDict):
    type: ReadOnly[Literal["success"]]
    webhook: ReadOnly[_WebhookData]


class _ValidationFailure(TypedDict):
    type: ReadOnly[Literal["error"]]
    reason: ReadOnly[str]


_ValidationResult = _ValidationSuccess | _ValidationFailure


@tracer.capture_lambda_handler
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    messages = event["Records"]

    failures: list[str] = []

    for message in messages:
        validation_result = _validate_message(message)

        if validation_result["type"] == "error":
            _send_to_dlq_immediately(message, validation_result["reason"])
            continue

        webhook_data = validation_result["webhook"]

        with use_metrics() as operation_metrics:
            operation_metrics.put_dimensions(
                {
                    MetricConstants.OPERATION: "RunWebhookEvent",
                    MetricConstants.EVENT: webhook_data["name"],
                }
            )
            try:
                _handle_lemonsqueezy_webhook(webhook_data["name"], webhook_data["body"])
            except NoHandlerError:
                logger.exception(
                    "No handler configured for webhook type %s", webhook_data["name"]
                )
                operation_metrics.put_metric(MetricConstants.FAILURE, 1)
                _send_to_dlq_immediately(message, "no_webhook_handler")
            except Exception:
                logger.exception(
                    "Unhandled exception when handling an SQS event, entire body: %s",
                    message,
                )
                operation_metrics.put_metric(MetricConstants.FAILURE, 1)
                failures.append(message["messageId"])
            else:
                operation_metrics.put_metric(MetricConstants.SUCCESS, 1)
            finally:
                operation_metrics.put_metric(MetricConstants.COUNT, 1)

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _validate_message(message: SqsMessage) -> _ValidationResult:
    if not _verify_message_authenticity(message):
        logger.warning(
            "Received an invalid or malicious webhook; payload: %s", message["body"]
        )
        return {"type": "error", "reason": "not_authentic"}
    webhook_event_name = _get_sqs_string_message_attribute(message, "EventName")
    if webhook_event_name is None:
        logger.error(
            "The webhook event name was not mapped to a message attribute; body %s; attributes %s",
            message["body"],
            message["messageAttributes"],
        )
        return {"type": "error", "reason": "event_name_not_mapped"}
    try:
        webhook_body: dict[str, Any] = json.loads(message["body"])
    except ValueError:
        logger.exception(
            "Unable to parse a validated webhook message as JSON; body %s",
            message["body"],
        )
        return {"type": "error", "reason": "bad_json"}

    return {
        "type": "success",
        "webhook": {
            "name": webhook_event_name,
            "body": webhook_body,
        },
    }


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


def _verify_message_authenticity(raw_message: SqsMessage):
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
            raise NoHandlerError


class NoHandlerError(Exception):
    pass
