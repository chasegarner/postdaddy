from dataclasses import dataclass
from datetime import timedelta
import logging
from typing import (
    Any,
    Iterator,
    Literal,
    Optional,
    Type,
    TypeVar,
    TypedDict,
    cast,
)

from indexing.handlers.sources import raw_redditor
from indexing.runner import IndexRunner
from indexing.task import RunInfoProtocol
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, now


class RedditorMetadataRow(TypedDict):
    id: str  # "redditor_<username>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    comments_loaded: bool
    posts_loaded: bool
    display_name: str
    index_version: int


T = TypeVar("T")

_METADATA_SORT_KEY = "metadata"
COMMENTS_QUEUE_EVENT_TYPE = "redditor_comments"
POSTS_QUEUE_EVENT_TYPE = "redditor_posts"


logger = logging.getLogger(__name__)


def _make_redditor_partition_key(username: str):
    return f"subreddit_{username}"


class RedditorHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_all_data(self, username: str):
        metadata_row = self._get_all_data_rows(username.lower())

        if incomplete_status := self._index_if_necessary(username, metadata_row):
            return incomplete_status

        # TODO: Support partial completion...
        index_status = "ready"

        return {
            "status": index_status,
            "comments": {
                "by_subreddit": None,
                "time": [0],
                "words": None,
                "top": None,
                "total": 0,
                "last_updated": None,
            },
            "posts": {
                "by_subreddit": None,
                "time": [0],
                "words": None,
                "top": None,
                "total": 0,
                "last_updated": None,
            },
        }

    def _index_if_necessary(
        self,
        username: str,
        metadata_row: Optional[RedditorMetadataRow],
    ):
        if not metadata_row:
            if not raw_redditor.does_redditor_exist(username):
                return {"status": "failed", "reason": "no_exist"}
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            self._request_indexing(username)
            return {"status": "pending"}

        if last_updated := metadata_row["last_updated"]:
            last_updated = get_datetime_from_iso_string(last_updated)
            if now() > (last_updated + timedelta(days=30)):
                self._request_indexing(username)

    def _get_all_data_rows(self, username: str):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _METADATA_SORT_KEY,
                },
                # {
                #     "id": _make_redditor_partition_key(username),
                #     "sort_key": _BEST_TIMES_SORT_KEY,
                # },
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, RedditorMetadataRow)
        # raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, SubredditTimeRow)

        return raw_metadata_row

    def _request_indexing(self, username: str):
        self._queue_adapter.enqueue(
            {"type": COMMENTS_QUEUE_EVENT_TYPE, "name": username}
        )
        self._queue_adapter.enqueue({"type": POSTS_QUEUE_EVENT_TYPE, "name": username})


def _find(rows: Any, sort_key: str, type: Type[T]) -> Optional[T]:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type, row)
    return None


@dataclass
class RedditorInfo(RunInfoProtocol):
    banned: bool

    def is_non_indexable(self):
        return False


class RedditorCommentIndexer(IndexRunner[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str, table_adapter: DynamoAdapter):
        self._username = username.lower()
        self._writer = table_adapter
        self._steps = []

    def get_initial_run_info(self):
        return RedditorInfo(False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        return raw_redditor.get_comments(self._username, "top", "year")


class RedditorPostIndexer(IndexRunner[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str, table_adapter: DynamoAdapter):
        self._username = username.lower()
        self._writer = table_adapter
        self._steps = []

    def get_initial_run_info(self):
        return RedditorInfo(False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        return raw_redditor.get_posts(self._username, "top", "year")
