import json
import logging
from time import time
from typing import Any, TypedDict

from codeguru_profiler_agent import with_lambda_profiler  # type: ignore

from indexing.handlers.autocomplete import (
    SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE,
    SubredditAutocompleteIndexer,
)
from indexing.handlers.redditor import (
    COMMENTS_QUEUE_EVENT_TYPE,
    POSTS_QUEUE_EVENT_TYPE,
    RedditorCommentIndexer,
    RedditorPostIndexer,
)
from indexing.handlers.sources.error import StopIndexing
from indexing.handlers.subreddits.aggregate.indexer import SubredditIndexer
from indexing.handlers.subreddits.aggregate.model import SUBREDDIT_QUEUE_EVENT_TYPE
from indexing.handlers.subreddits.metadata.indexer import SubredditMetadataIndexer
from indexing.handlers.subreddits.metadata.model import (
    SUBREDDIT_METADATA_QUEUE_EVENT_TYPE,
)
from shared.dynamo import DynamoAdapter
from shared.reddit.authorization import ScriptAppRedditSecret
from shared.reddit.client import (
    RedditClient,
    RedditPermissionsError,
    RedditSecret,
    RedditServiceUnavaliableError,
)
from shared.secret import get_optional_typed_secret, get_typed_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require

_INDEX_BOT_SECRET_NAME = require("INDEX_BOT_SECRET_NAME")
_INDEX_BOT_SFW_SECRET_NAME = require("INDEX_BOT_SFW_SECRET_NAME")
_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")
_REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_index_table_adapter = DynamoAdapter(_INDEX_TABLE_NAME)
_index_bot_secret = get_optional_typed_secret(
    _INDEX_BOT_SECRET_NAME, ScriptAppRedditSecret
)
_index_bot_sfw_secret = get_optional_typed_secret(
    _INDEX_BOT_SFW_SECRET_NAME, ScriptAppRedditSecret
)
_reddit_client = RedditClient(get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret))


class _TempToken(TypedDict):
    token: str | None
    expiry: int | None


_stored_tokens: dict[str, _TempToken] = {}


@with_lambda_profiler("IndexingLambda")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_index_event(body)
        except StopIndexing:
            logger.error("Error encountered when retrieving data from Reddit")
        except Exception:
            logger.exception("Failed to process indexing event")
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _handle_index_event(index_event: dict[str, Any]):  # RawIndexEvent):
    event_type = index_event["type"]
    first_index = index_event["first_index"]
    if event_type == SUBREDDIT_QUEUE_EVENT_TYPE:
        SubredditIndexer(
            index_event["name"], index_event["period"], _index_table_adapter
        ).run(is_first_index=first_index)
    elif event_type == COMMENTS_QUEUE_EVENT_TYPE:
        RedditorCommentIndexer(index_event["name"], _index_table_adapter).run(
            is_first_index=first_index
        )
    elif event_type == POSTS_QUEUE_EVENT_TYPE:
        RedditorPostIndexer(index_event["name"], _index_table_adapter).run(
            is_first_index=first_index
        )
    elif event_type == SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE:
        if not _index_bot_secret or not _index_bot_sfw_secret:
            return
        SubredditAutocompleteIndexer(
            index_event["name"],
            index_event["nsfw"],
            _index_table_adapter,
            _reddit_client,
            _get_token(
                _reddit_client,
                _index_bot_secret if index_event["nsfw"] else _index_bot_sfw_secret,
            ),
        ).run(is_first_index=first_index)
    elif event_type == SUBREDDIT_METADATA_QUEUE_EVENT_TYPE:
        if not _index_bot_secret:
            return
        SubredditMetadataIndexer(
            index_event["name"],
            _index_table_adapter,
            _get_token(_reddit_client, _index_bot_secret),
        ).run(is_first_index=first_index)


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _get_token(client: RedditClient, secret: ScriptAppRedditSecret):
    global _stored_tokens

    try:
        last_access_token = _stored_tokens[secret["username"]]
    except KeyError:
        last_access_token: _TempToken = {"token": None, "expiry": None}

    token_valid = (
        last_access_token["expiry"] is not None
        and int(time()) < last_access_token["expiry"]
    )
    if last_access_token["token"] is None or not token_valid:
        try:
            token_payload = client.get_tokens_using_password(
                secret["username"], secret["password"]
            )
        except (RedditPermissionsError, RedditServiceUnavaliableError):
            raise StopIndexing
        last_access_token["token"] = token_payload["access_token"]
        last_access_token["expiry"] = int(time()) + token_payload["expires_in"] - 60

    _stored_tokens[secret["username"]] = last_access_token

    return last_access_token["token"]
