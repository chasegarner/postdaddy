import json
import logging
from typing import Any, Callable, cast

from shared import autoresponder, deletion, teams
from shared.dynamo import DynamoAdapter
from shared.email import EmailSender
from shared.event_manager import EventManager
from shared.events.context import RunnerContext
from shared.events.model import AllEventTypes, RawEvents, generate_batch_item_failures
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.secret import get_secret
from shared.sqs import SqsAdapter
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


EventHandler = Callable[[RunnerContext, str, Any], bool]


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
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)

_accessor = RedditConnectionsAccessor(
    accounts_table_name=REDDIT_ACCOUNTS_TABLE_NAME,
    base_api_endpoint=BASE_API_ENDPOINT,
)
_runner_context = RunnerContext(
    AUTORESPONDER_TABLE_NAME,
    REDDIT_SECRET,
    _accessor,
    POST_TABLE_NAME,
    TEAM_TABLE_NAME,
    USER_POOL_ID,
    EmailSender(DOMAIN_NAME),
    EventManager(SqsAdapter(EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)),
)

_all_event_handlers: dict[AllEventTypes, EventHandler] = {
    **autoresponder.register_event_types(),
    **deletion.register_event_types(),
    **teams.register_event_types(),
}


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body: RawEvents = json.loads(record["body"])

        try:
            handler = _all_event_handlers[body["event_type"]]
        except KeyError:
            logger.error(
                'Handler(s) cannot be found for payload type "%s". This may be due to an oversight or an internal error in the dynamic dispatch.',
                body["event_type"],
            )
            failures.append(record["messageId"])
            continue

        try:
            handler(_runner_context, body["principal_id"], body["payload"])
        # except NonRetryableError as e:
        #     logger.exception("Failed to make a post to Reddit")
        #     if e.send_to_dlq:
        #         failures.append(record["messageId"])
        except Exception:
            logger.exception("Completely unhandled exception")
            failures.append(record["messageId"])

    return generate_batch_item_failures(failures)


# def _run_one_time_event(
#     event: RawEvent,
#     handler: EventHandler
# ):
#     handler()
