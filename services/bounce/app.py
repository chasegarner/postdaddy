from collections.abc import Mapping
import json
import logging
from typing import Any, TypedDict

from shared.dynamo import DynamoAdapter
from shared.environment import get_application_stage_name, require
from shared.types import LambdaContext

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_BOUNCE_COMPLAINT_TABLE_NAME = require("BOUNCE_COMPLAINT_TABLE_NAME")
_table_adapter = DynamoAdapter(_BOUNCE_COMPLAINT_TABLE_NAME)


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class _BouncedRecipient(TypedDict):
    emailAddress: str
    action: str
    status: str
    diagnosticCode: str


class _Bounce(TypedDict):
    bounceType: str
    bounceSubType: str
    bouncedRecipients: list[_BouncedRecipient]
    timestamp: str
    feedbackId: str
    reportingMTA: str


class _ComplainedRecipient(TypedDict):
    emailAddress: str


class _Complaint(TypedDict):
    complainedRecipients: list[_ComplainedRecipient]
    timestamp: str
    feedbackId: str
    userAgent: str
    complaintFeedbackType: str
    arrivalDate: str


class _Mail(TypedDict):
    timestamp: str
    messageId: str
    source: str
    sourceArn: str
    sourceIp: str
    sendingAccountId: str
    destination: list[str]
    headersTruncated: bool
    headers: list[Mapping[str, str]]
    commonHeaders: Mapping[str, Any]


class _SnsMessage(TypedDict):
    notificationType: str
    bounce: _Bounce
    complaint: _Complaint
    mail: _Mail


class _Sns(TypedDict):
    Message: str


class _Record(TypedDict):
    Sns: _Sns


class _Event(TypedDict):
    Records: list[_Record]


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
