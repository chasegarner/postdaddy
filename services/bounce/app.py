from collections.abc import Mapping
import json
import logging
from typing import Any, Final, ReadOnly, TypedDict

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext
from shared.environment import get_application_stage_name, require

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_BOUNCE_COMPLAINT_TABLE_NAME: Final = require("BOUNCE_COMPLAINT_TABLE_NAME")
_table_adapter: Final = DynamoAdapter(_BOUNCE_COMPLAINT_TABLE_NAME)


logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class _BouncedRecipient(TypedDict):
    emailAddress: ReadOnly[str]
    action: ReadOnly[str]
    status: ReadOnly[str]
    diagnosticCode: ReadOnly[str]


class _Bounce(TypedDict):
    bounceType: ReadOnly[str]
    bounceSubType: ReadOnly[str]
    bouncedRecipients: ReadOnly[list[_BouncedRecipient]]
    timestamp: ReadOnly[str]
    feedbackId: ReadOnly[str]
    reportingMTA: ReadOnly[str]


class _ComplainedRecipient(TypedDict):
    emailAddress: ReadOnly[str]


class _Complaint(TypedDict):
    complainedRecipients: ReadOnly[list[_ComplainedRecipient]]
    timestamp: ReadOnly[str]
    feedbackId: ReadOnly[str]
    userAgent: ReadOnly[str]
    complaintFeedbackType: ReadOnly[str]
    arrivalDate: ReadOnly[str]


class _Mail(TypedDict):
    timestamp: ReadOnly[str]
    messageId: ReadOnly[str]
    source: ReadOnly[str]
    sourceArn: ReadOnly[str]
    sourceIp: ReadOnly[str]
    sendingAccountId: ReadOnly[str]
    destination: ReadOnly[list[str]]
    headersTruncated: ReadOnly[bool]
    headers: ReadOnly[list[Mapping[str, str]]]
    commonHeaders: ReadOnly[Mapping[str, Any]]


class _SnsMessage(TypedDict):
    notificationType: ReadOnly[str]
    bounce: ReadOnly[_Bounce]
    complaint: ReadOnly[_Complaint]
    mail: ReadOnly[_Mail]


class _Sns(TypedDict):
    Message: ReadOnly[str]


class _Record(TypedDict):
    Sns: ReadOnly[_Sns]


class _Event(TypedDict):
    Records: ReadOnly[list[_Record]]


def handler(event: _Event, _context: LambdaContext):
    logger.info("Received event: %s", json.dumps(event, indent=2))

    # Process each SNS message
    for record in event["Records"]:
        sns_message: _SnsMessage = json.loads(record["Sns"]["Message"])
        notification_type = sns_message["notificationType"]

        if notification_type == "Bounce":
            process_bounce(sns_message["bounce"])
        elif notification_type == "Complaint":
            process_complaint(sns_message["complaint"])
        else:
            logger.warning("Unsupported notification type: %s", notification_type)


def process_bounce(bounce: _Bounce):
    for recipient in bounce["bouncedRecipients"]:
        _table_adapter.write(
            {
                "email": recipient["emailAddress"],
                "timestamp": bounce["timestamp"],
                "type": "bounce",
                "details": {
                    "action": recipient["action"],
                    "diagnostic_code": recipient["diagnosticCode"],
                    "status": recipient["status"],
                },
                "bounce": {
                    "type": bounce["bounceType"],
                    "subtype": bounce["bounceSubType"],
                    "feedback_id": bounce["feedbackId"],
                    "reporting_mta": bounce["reportingMTA"],
                },
            }
        )
        logger.info("Bounced recipient: %s", recipient["emailAddress"])


def process_complaint(complaint: _Complaint):
    for recipient in complaint["complainedRecipients"]:
        _table_adapter.write(
            {
                "email": recipient["emailAddress"],
                "timestamp": complaint["timestamp"],
                "type": "complaint",
                "complaint": {
                    "feedback_id": complaint["feedbackId"],
                    "user_agent": complaint["userAgent"],
                    "complaint_feedback_type": complaint["complaintFeedbackType"],
                    "arrival_date": complaint["arrivalDate"],
                },
            }
        )
        logger.info("Complained recipient: %s", recipient["emailAddress"])
