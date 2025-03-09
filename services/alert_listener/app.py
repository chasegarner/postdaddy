import base64
import gzip
import json
import logging
from typing import Final, ReadOnly, TypedDict, cast

from alert_listener.sender import NotificationSender
from shared.aws.lambda_types import LambdaContext
from shared.environment import get_application_stage_name, require

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_NOTIFICATION_TOPIC_ARN: Final = require("NOTIFICATION_TOPIC_ARN")
_ALERT_TOPIC_ARN: Final = require("ALERT_TOPIC_ARN")
_ALARM_TOPIC_ARN: Final = require("ALARM_TOPIC_ARN")

logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_notification_sender: Final = NotificationSender(
    notification_topic_arn=_NOTIFICATION_TOPIC_ARN,
    alert_topic_arn=_ALERT_TOPIC_ARN,
    alarm_topic_arn=_ALARM_TOPIC_ARN,
)


class _DecompressedLogEvent(TypedDict):
    id: ReadOnly[str]
    timestamp: ReadOnly[int]
    message: ReadOnly[str]


class _AwsLogs(TypedDict):
    data: ReadOnly[str]


class _SubscriptionEvent(TypedDict):
    awslogs: ReadOnly[_AwsLogs]


def handler(event: _SubscriptionEvent, _context: LambdaContext):
    # Decode and decompress the log data
    log_data = base64.b64decode(event["awslogs"]["data"])
    decompressed_logs = gzip.decompress(log_data)

    # Load the log events as JSON
    log_events = json.loads(decompressed_logs)

    # Iterate through the log events
    for raw_log_event in log_events["logEvents"]:
        log_event = cast(_DecompressedLogEvent, raw_log_event)

        if "_TRIGGER_29A7xJ_Uc_Np" in log_event["message"]:
            _handle_manual_alert_trigger(log_event["message"])
        elif "Traceback (most recent call last):" in log_event["message"]:
            _handle_exception_trigger(log_event["message"])
        else:
            logger.error(
                "Unrecognized alert type for log message: %s", log_event["message"]
            )
            _notification_sender.send_alert(
                f"Unrecognized alert type for log message: {log_event['message']}"
            )

    return {"statusCode": 200}


def _handle_manual_alert_trigger(message: str):
    message_prefix, message_content = message.split(
        "_TRIGGER_29A7xJ_Uc_Np: ", maxsplit=1
    )

    if "NOTIFICATION" in message_prefix:
        logger.info("Sending notification: %s", message_content)
        _notification_sender.send_notification(message_content)
    elif "ALERT" in message_prefix:
        logger.warning("Sending alert: %s", message_content)
        _notification_sender.send_alert(message_content)
    else:
        logger.error("Sending alarm: %s", message_content)
        _notification_sender.send_alarm(message_content)


def _handle_exception_trigger(message: str):
    logger.warning("Sending alert: %s", message)
    # TODO (PD-275): This is hardcoded to event runner service since it's the only service using this functionality
    _notification_sender.send_alert("A traceback was found in the EventRunnerService")
