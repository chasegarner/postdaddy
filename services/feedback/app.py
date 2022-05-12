import functools
import html
from http import HTTPStatus
import logging
import textwrap
from typing import Any, Callable

import requests

from shared.error import PermissionsError
from shared.routing import RequestContext, respond, respond_with_error, run_router
from shared.secret import get_secret
from shared.types import LambdaApiGatewayEvent
from shared.user import get_authorized_user, User
from shared.util import require


APP_ID = require("APP_ID")
BASE_PAYLOAD = {"parse_mode": "HTML"}
TELEGRAM_SECRET_NAME = require("TELEGRAM_SECRET_NAME")
BOT_TOKEN = get_secret(TELEGRAM_SECRET_NAME)["key"]
BUG_CHANNEL_ID = "-1001666434999"
DEBUG = require("STAGE") != "prod"
FEEDBACK_CHANNEL_ID = "-1001554843354"
SEND_MESSAGE_URL = "https://api.telegram.org/bot{bot_token}/sendMessage"


logger = logging.getLogger(__name__)


# TODO: Add a metric per API for user for usage, throtting, and alarming purposes !!
# TODO: Also include user pay plan information in feedback bot
def handler(event: LambdaApiGatewayEvent, _context: Any):
    try:
        return run_router(event, _build_authorized_user, ROUTES, DEBUG)
    except PermissionsError as e:
        # TODO: This doesn't work
        return respond_with_error(
            HTTPStatus.FORBIDDEN, e.reason, exception=e, debug=DEBUG
        )


def _build_authorized_user(context: RequestContext):
    return get_authorized_user(APP_ID, context.cookies)


def require_verified_email(function_to_wrap: Callable[[Any, User], dict[str, Any]]):
    @functools.wraps(function_to_wrap)
    def wrapper(context: Any, authorized_user: User):
        if not authorized_user.email_verified:
            raise PermissionsError("You must verify your email address to do that.")
        return function_to_wrap(context, authorized_user)

    return wrapper


@require_verified_email
def send_feedback(context: RequestContext, authorized_user: User):
    try:
        message = context.body["message"]
    except KeyError:
        return respond(HTTPStatus.BAD_REQUEST)
    contents = textwrap.dedent(
        f"""
    <b>From:</b> {authorized_user.name} ({authorized_user.email})

    <b>Message:</b> {html.escape(message)}
    """
    ).strip()
    send_message(contents, FEEDBACK_CHANNEL_ID)
    return respond(HTTPStatus.OK)


@require_verified_email
def send_bug_report(context: RequestContext, authorized_user: User):
    try:
        message = context.body["message"]
    except KeyError:
        return respond(HTTPStatus.BAD_REQUEST)
    contents = textwrap.dedent(
        f"""
    <b>From:</b> {authorized_user.name} ({authorized_user.email})

    <b>Message:</b> {html.escape(message)}

    <b>User-Agent:</b> {html.escape(context.body.get("user_agent", "(not available)"))}
    """
    ).strip()
    send_message(contents, BUG_CHANNEL_ID)
    return respond(HTTPStatus.OK)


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


ROUTES = {
    "/support/feedback": {
        "POST": send_feedback,
    },
    "/support/bug": {"POST": send_bug_report},
}
