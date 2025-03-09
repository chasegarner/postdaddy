import json
import logging
from typing import Any, Final

from codeguru_profiler_agent import with_lambda_profiler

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
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent
from shared.aws.secret import get_typed_secret
from shared.environment import require
from shared.reddit.authorization import RedditConnectionsAccessor, TokenGetter
from shared.reddit.client import RedditClient, RedditSecret

_INDEX_TABLE_NAME: Final = require("INDEX_TABLE_NAME")
_REDDIT_SECRET_NAME: Final = require("REDDIT_SECRET_NAME")
_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_index_table_adapter: Final = DynamoAdapter(_INDEX_TABLE_NAME)
_accounts_table_adapter: Final = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_reddit_secret: Final = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_reddit_client: Final = RedditClient(_reddit_secret)
_reddit_authorizer: Final = RedditConnectionsAccessor(
    reddit_table_adapter=_accounts_table_adapter,
    reddit_secret=_reddit_secret,
    reddit_client=_reddit_client,
    account_connection_adapter=None,
    base_api_endpoint="",
)
_token_getter: Final = TokenGetter(_reddit_authorizer)


@with_lambda_profiler("IndexingLambda")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_index_event(body, _reddit_client, _token_getter)
        except StopIndexing:
            logger.error("Error encountered when retrieving data from Reddit")
        except Exception:
            logger.exception("Failed to process indexing event")
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _handle_index_event(
    index_event: dict[str, Any], reddit_client: RedditClient, token_getter: TokenGetter
):  # RawIndexEvent):
    event_type = index_event["type"]
    first_index = index_event["first_index"]
    if event_type == SUBREDDIT_QUEUE_EVENT_TYPE:
        token = token_getter.get_latest_token("indexing")
        if not token:
            raise StopIndexing
        logger.info(
            "Performing a subreddit-wide index of r/%s for period %s",
            index_event["name"],
            index_event["period"],
        )
        SubredditIndexer(
            index_event["name"],
            index_event["period"],
            _index_table_adapter,
            reddit_client,
            token,
        ).run(is_first_index=first_index)
    elif event_type == COMMENTS_QUEUE_EVENT_TYPE:
        logger.info(
            "Performing a user/Redditor comments index for user u/%s",
            index_event["name"],
        )
        RedditorCommentIndexer(index_event["name"], _index_table_adapter).run(
            is_first_index=first_index
        )
    elif event_type == POSTS_QUEUE_EVENT_TYPE:
        logger.info(
            "Performing a user/Redditor post index for user u/%s", index_event["name"]
        )
        RedditorPostIndexer(index_event["name"], _index_table_adapter).run(
            is_first_index=first_index
        )
    elif event_type == SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE:
        token = token_getter.get_latest_token(
            "indexing" if index_event["nsfw"] else "indexing_sfw"
        )
        if not token:
            raise StopIndexing
        logger.info(
            "Performing a(n) %s subreddit autocomplete index for query %s",
            "nsfw" if index_event["nsfw"] else "non-nsfw",
            index_event["name"],
        )
        SubredditAutocompleteIndexer(
            index_event["name"],
            _index_table_adapter,
            _reddit_client,
            token,
            nsfw=index_event["nsfw"],
        ).run(is_first_index=first_index)
    elif event_type == SUBREDDIT_METADATA_QUEUE_EVENT_TYPE:
        token = token_getter.get_latest_token("indexing")
        if not token:
            raise StopIndexing
        logger.info(
            "Performing a subreddit metadata index of r/%s", index_event["name"]
        )
        SubredditMetadataIndexer(
            index_event["name"], _index_table_adapter, reddit_client, token
        ).run(is_first_index=first_index)


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]
