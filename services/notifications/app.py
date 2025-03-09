import logging
from typing import Final

from aws_lambda_powertools import Tracer

from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent

# from shared.notification_types import RedgifsConnectionNotificationMessage
from shared.aws.sqs import SqsAdapter
from shared.aws.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.emails import EmailSender
from shared.environment import get_application_stage_name, require

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)

_DOMAIN_NAME: Final = require("DOMAIN_NAME")
_SEND_EMAIL_QUEUE_URL: Final = require("SEND_EMAIL_QUEUE_URL")


tracer: Final = Tracer(service="NotificationService")


def _resolve_route(message: Message):
    try:
        notification_type: str = message.json_body["notification_type"]
    except KeyError:
        logger.info("Could not find notification_type in message payload")
        return None

    resolved_path = f"/{notification_type}"

    logger.info("Resolved route path is %s", resolved_path)

    return resolved_path


route_resolver: Final = StringDictionaryRouteResolver(_resolve_route)
router: Final = SqsRouter(route_resolver)
_email_sender: Final = EmailSender(SqsAdapter(_SEND_EMAIL_QUEUE_URL))


@tracer.capture_lambda_handler
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    return router.run(event)


@router.route("/notification/connection/redgifs")
def send_redgifs_expiration_message(_message: Message):
    # message_info = cast(RedgifsConnectionNotificationMessage, message.json_body)
    logger.info("Received a RedGIFs account re-authorization notification")
    # _email_sender.send_email(
    #     "Notification",
    #     message_info["recipient_email"],
    #     f"[ACTION REQUIRED] Reauthorize RedGIFs Account: {message_info['username']}",
    #     f"The connection to your RedGIFs account {message_info['username']} expires at {message_info['expiration_date']}. PostDaddy requires this authorization to be current to upload photos and videos to this account.\n\nIf you do not re-authorize the account within {message_info['days_until_expiration']} days, any posts scheduled for this account will fail.\n\nGo to the connected accounts settings page to re-authorize the account: {_DOMAIN_NAME}/settings/accounts",
    #     name=message_info["recipient_name"],
    # )
    return True
