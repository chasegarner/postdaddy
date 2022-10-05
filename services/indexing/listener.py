import json
import logging
from typing import Any

from indexing.handlers.redditor import RedditorIndexer
from indexing.handlers.subreddit import SubredditIndexer
from shared.dynamo import DynamoAdapter
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_index_table_adapter = DynamoAdapter(_INDEX_TABLE_NAME)


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_index_event(body)
        except Exception:
            logger.exception("Failed to process indexing event")
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _handle_index_event(index_event: dict[str, Any]):  # RawIndexEvent):
    if index_event["type"] == "subreddit":
        SubredditIndexer(index_event["name"], _index_table_adapter).run()
    elif index_event["type"] == "redditor":
        RedditorIndexer(index_event["name"], _index_table_adapter).run()


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]
