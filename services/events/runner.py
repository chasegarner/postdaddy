import json
import logging
from typing import Callable, Literal, TypedDict, Union, cast

# TODO: Use asyncpraw for better performance?
import praw  # type: ignore
from praw import exceptions  # type: ignore
from praw import models as praw_models  # type: ignore
from prawcore import exceptions as pc_exceptions  # type: ignore

from shared import autoresponder
from shared.error import PreconditionError
from shared.event_model import EventType, generate_batch_item_failures, RunnerContext
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.secret import get_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
REDDIT_SECRET = cast(RedditSecret, get_secret(REDDIT_SECRET_NAME))
AUTORESPONDER_TABLE_NAME = require("AUTORESPONDER_TABLE_NAME")
DOMAIN_NAME = require("DOMAIN_NAME")
REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")


logger = logging.getLogger(__name__)


class SampleEventType(TypedDict):
    event_type: Literal[EventType.DELETE_SCHEDULED_POSTS]


EventConstructType = Union[autoresponder.EVENT_TYPES, SampleEventType]


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    accessor = RedditConnectionsAccessor(REDDIT_ACCOUNTS_TABLE_NAME, DOMAIN_NAME, "")
    context = RunnerContext(AUTORESPONDER_TABLE_NAME, REDDIT_SECRET, accessor)

    handlers: dict[EventType, Callable[[RunnerContext, EventConstructType], None]] = {
        **autoresponder.register_event_types()
    }  # type: ignore

    for record in records:
        body: EventConstructType = json.loads(record["body"])

        try:
            handler = handlers[body["event_type"]]
        except KeyError:
            raise PreconditionError(
                "Handler cannot be found for the payload type. This may be due to an internal error in the dynamic dispatch."
            )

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
