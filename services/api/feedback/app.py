import html
from http import HTTPStatus
import logging
import textwrap
from typing import Any, Literal, TypedDict

from aws_lambda_powertools import Tracer
import requests

from shared.common_routing import make_user_principal_builder, require_verified_email
from shared.principal import AuthenticatedPrincipal
from shared.routing import HttpMethod, PrincipalRouter, RequestContext, respond, success
from shared.secret import get_typed_secret
from shared.tc import trycast
from shared.types import LambdaApiGatewayEvent
from shared.user import User, UserPool
from shared.util import require


class TelegramSecret(TypedDict):
    key: str
    premium_channel_id: str
    basic_channel_id: str


SupportTopic = Literal[
    "general-support", "feature-request", "bug-report", "billing-issue", "other"
]


class SupportPayload(TypedDict):
    topic: SupportTopic
    message: str
    user_agent: str
    version: str


STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

BASE_PAYLOAD = {"parse_mode": "HTML"}
TELEGRAM_SECRET_NAME = require("TELEGRAM_SECRET_NAME")
TELEGRAM_SECRET = get_typed_secret(TELEGRAM_SECRET_NAME, TelegramSecret)
BOT_TOKEN = TELEGRAM_SECRET["key"]
PREMIUM_CHANNEL_ID = TELEGRAM_SECRET["premium_channel_id"]
IN_DEV_STAGE = STAGE != "prod"
BASIC_CHANNEL_ID = TELEGRAM_SECRET["basic_channel_id"]
SEND_MESSAGE_URL = "https://api.telegram.org/bot{bot_token}/sendMessage"
USER_POOL_ID = require("USER_POOL_ID")


logger = logging.getLogger(__name__)
_user_pool = UserPool(USER_POOL_ID)
tracer = Tracer(service="FeedbackService")

router = PrincipalRouter(
    make_user_principal_builder(_user_pool), development=IN_DEV_STAGE
)


# TODO: Add a metric per API for user for usage, throtting, and alarming purposes !!
# TODO: Also include user pay plan information in feedback bot
@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaApiGatewayEvent, _context: Any):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    return router.run(event)


@router.authorized_route("/support/request", method=HttpMethod.POST)
@require_verified_email
def submit_report_request(context: RequestContext, principal: AuthenticatedPrincipal):
    contents = trycast(SupportPayload, context.body)

    if not contents:
        return respond(HTTPStatus.BAD_REQUEST, "Invalid request format")

    contents = textwrap.dedent(
        f"""
    <b>From:</b> {_get_user_identity_string(principal.user)}

    <b>Topic:</b> {html.escape(contents['topic'])}

    <b>Message:</b> {html.escape(contents['message'])}

    <b>Application Version:</b> {html.escape(contents['version'])}
    <b>User Agent:</b> {html.escape(contents['user_agent'])}
    """
    ).strip()
    _send_message(
        contents,
        PREMIUM_CHANNEL_ID if _is_paid_user() else BASIC_CHANNEL_ID,
    )
    return success()


def _is_paid_user():
    return True


def _send_message(content: str, chat_id: str):
    url = SEND_MESSAGE_URL.format(bot_token=BOT_TOKEN)
    try:
        with requests.post(
            url, timeout=5, data={**BASE_PAYLOAD, "chat_id": chat_id, "text": content}
        ) as response:
            if response.status_code >= 400:
                logger.error(
                    "Received an error (code %s) from Telegram: %s",
                    response.status_code,
                    response.text,
                )
                raise RuntimeError("Failed to send a message")
            data = response.json()
        if data.get("ok") is not True:
            logger.fatal("Failed to send message bot for user (%s), post (%s")
            raise RuntimeError("Failed to send a message")
    except requests.Timeout:
        logger.exception("Request to Telegram bot timed out")
        raise RuntimeError("Request timed out")


def _get_user_identity_string(user: User):
    if user.name:
        return f"{user.name} ({user.email})"
    return user.email
