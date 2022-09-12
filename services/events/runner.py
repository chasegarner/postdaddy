import json
import logging
from typing import Any, Callable, Union, cast

# TODO: Use asyncpraw for better performance?
import praw  # type: ignore
from praw import exceptions  # type: ignore
from praw import models as praw_models  # type: ignore

from shared import autoresponder, deletion, teams
from shared.email import EmailSender
from shared.events.context import RunnerContext
from shared.events.model import EventType, generate_batch_item_failures
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.secret import get_secret
from shared.sqs import SqsAdapter
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
REDDIT_SECRET = cast(RedditSecret, get_secret(REDDIT_SECRET_NAME))
AUTORESPONDER_TABLE_NAME = require("AUTORESPONDER_TABLE_NAME")
DOMAIN_NAME = require("DOMAIN_NAME")
BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")
POST_TABLE_NAME = require("POST_TABLE_NAME")
USER_POOL_ID = require("USER_POOL_ID")
TEAM_TABLE_NAME = require("TEAM_TABLE_NAME")
EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")


logger = logging.getLogger(__name__)

EventConstructType = Union[autoresponder.EVENT_TYPES, deletion.DeleteEventType]


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    accessor = RedditConnectionsAccessor(
        accounts_table_name=REDDIT_ACCOUNTS_TABLE_NAME,
        base_api_endpoint=BASE_API_ENDPOINT,
    )
    context = RunnerContext(
        AUTORESPONDER_TABLE_NAME,
        REDDIT_SECRET,
        accessor,
        POST_TABLE_NAME,
        TEAM_TABLE_NAME,
        USER_POOL_ID,
        EmailSender(DOMAIN_NAME),
        SqsAdapter(EVENT_QUEUE_URL),
    )

    all_event_handlers = _merge_event_handlers(
        autoresponder.register_event_types(),
        deletion.register_event_types(),
        teams.register_event_types(),
    )

    for record in records:
        body: EventConstructType = json.loads(record["body"])

        try:
            handlers = all_event_handlers[body["event_type"]]
        except KeyError:
            logger.error(
                'Handler(s) cannot be found for payload type "%s". This may be due to an oversight or an internal error in the dynamic dispatch.',
                body["event_type"],
            )
            failures.append(record["messageId"])
            continue

        for handler in handlers:
            try:
                handler(context, body)
            # except NonRetryableError as e:
            #     logger.exception("Failed to make a post to Reddit")
            #     if e.send_to_dlq:
            #         failures.append(record["messageId"])
            except Exception:
                logger.exception("Completely unhandled exception")
                failures.append(record["messageId"])

    return generate_batch_item_failures(failures)


def _merge_event_handlers(
    *event_handlers: dict[EventType, Callable[[RunnerContext, Any], None]]
):
    all_handlers: dict[EventType, list[Callable[[RunnerContext, Any], None]]] = {}
    for handler in event_handlers:
        for event_type in handler.keys():
            try:
                all_handlers[event_type].append(handler[event_type])
            except KeyError:
                all_handlers[event_type] = [handler[event_type]]
    return all_handlers
