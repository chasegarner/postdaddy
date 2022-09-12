import functools
import html
from http import HTTPStatus
import logging
import textwrap
from typing import Any, Callable, TypedDict, cast

import requests

from shared.error import PermissionsError
from shared.routing import HttpMethod, PrincipalRouter, RequestContext, respond, success
from shared.secret import get_secret
from shared.types import LambdaApiGatewayEvent
from shared.user import get_authorized_user, User
from shared.util import require


class TelegramSecret(TypedDict):
    key: str
    bug_channel_id: str
    feedback_channel_id: str


STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

BASE_PAYLOAD = {"parse_mode": "HTML"}
TELEGRAM_SECRET_NAME = require("TELEGRAM_SECRET_NAME")
TELEGRAM_SECRET = cast(TelegramSecret, get_secret(TELEGRAM_SECRET_NAME))
BOT_TOKEN = TELEGRAM_SECRET["key"]
BUG_CHANNEL_ID = TELEGRAM_SECRET["bug_channel_id"]
IN_DEV_STAGE = STAGE == "dev"
FEEDBACK_CHANNEL_ID = TELEGRAM_SECRET["feedback_channel_id"]
SEND_MESSAGE_URL = "https://api.telegram.org/bot{bot_token}/sendMessage"
USER_POOL_ID = require("USER_POOL_ID")


logger = logging.getLogger(__name__)


def _build_user(context: RequestContext):
    return get_authorized_user(context.cookies, USER_POOL_ID)


router = PrincipalRouter[User](_build_user, development=True)


# TODO: Add a metric per API for user for usage, throtting, and alarming purposes !!
# TODO: Also include user pay plan information in feedback bot
def handler(event: LambdaApiGatewayEvent, _context: Any):
    return router.run(event)


def require_verified_email(function_to_wrap: Callable[[Any, User], dict[str, Any]]):
    @functools.wraps(function_to_wrap)
    def wrapper(context: Any, user: User):
        if not user.email_verified:
            raise PermissionsError("You must verify your email address to do that.")
        return function_to_wrap(context, user)

    return wrapper


@require_verified_email
@router.authorized_route("/support/feedback", method=HttpMethod.POST)
def send_feedback(context: RequestContext, user: User):
    try:
        message = context.body["message"]
    except KeyError:
        return respond(HTTPStatus.BAD_REQUEST)
    contents = textwrap.dedent(
        f"""
    <b>From:</b> {_get_user_identity_string(user)}

    <b>Application Version:</b> {html.escape(context.body.get("version", "(not available)"))}

    <b>Message:</b> {html.escape(message)}
    """
    ).strip()
    send_message(contents, FEEDBACK_CHANNEL_ID)
    return success()


@require_verified_email
@router.authorized_route("/support/bug", method=HttpMethod.POST)
def send_bug_report(context: RequestContext, user: User):
    try:
        message = context.body["message"]
    except KeyError:
        return respond(HTTPStatus.BAD_REQUEST)

    contents = textwrap.dedent(
        f"""
    <b>From:</b> {_get_user_identity_string(user)}

    <b>User-Agent:</b> {html.escape(context.body.get("user_agent", "(not available)"))}

    <b>Application Version:</b> {html.escape(context.body.get("version", "(not available)"))}

    <b>Message:</b> {html.escape(message)}
    """
    ).strip()
    send_message(contents, BUG_CHANNEL_ID)
    return success()


def send_message(content: str, chat_id: str):
    url = SEND_MESSAGE_URL.format(bot_token=BOT_TOKEN)
    with requests.post(
        url, data={**BASE_PAYLOAD, "chat_id": chat_id, "text": content}
    ) as response:
        data = response.json()
    if data.get("ok") != True:
        logger.fatal("Failed to send message bot for user (%s), post (%s")
        raise RuntimeError(
            "Failed to send a Telegram message. Check logs for more details."
        )


def _get_user_identity_string(user: User):
    if user.name:
        return f"{user.name} ({user.email})"
    return user.email
