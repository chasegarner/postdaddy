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
    Union,
    cast,
)

from indexing.handlers.sources import raw_redditor
from indexing.runner import IndexRunner
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, now


class RedditorMetadataRowFirstRun(TypedDict):
    id: str
    sort_key: Literal["metadata"]
    loading: Literal[True]


class RedditorMetadataRowFull(TypedDict):
    id: str  # "redditor_<username>"
    sort_key: Literal["metadata"]
    last_updated: str
    loading: bool
    display_name: str
    index_version: int
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


RedditorMetadataRow = Union[RedditorMetadataRowFull, RedditorMetadataRowFirstRun]

T = TypeVar("T")

_METADATA_SORT_KEY = "metadata"
_QUEUE_EVENT_TYPE = "redditor"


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

        # if (
        #     time_row is None
        #     or creator_stats_row is None
        #     or title_analysis_stats_row is None
        # ):
        #     return {"status": "pending"}

        return {
            "status": "ready",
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
            self._queue_adapter.enqueue({"type": _QUEUE_EVENT_TYPE, "name": username})
            return {"status": "pending"}

        # If last_updated is in metadata_row, it means a full index has been completed
        if "last_updated" in metadata_row:
            metadata_row = cast(RedditorMetadataRowFull, metadata_row)
        else:
            return {"status": "pending"}

        if metadata_row["banned"]:
            return {"status": "failed", "reason": "banned"}

        last_updated = get_datetime_from_iso_string(metadata_row["last_updated"])
        if now() > (last_updated + timedelta(days=30)):
            self._queue_adapter.enqueue({"type": _QUEUE_EVENT_TYPE, "name": username})

        if metadata_row["private"]:
            return {"status": "failed", "reason": "private"}
        if metadata_row["quarantined"]:
            return {"status": "failed", "reason": "quarantined"}
        if metadata_row["other_error"]:
            return {"status": "failed", "reason": "error"}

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


def _find(rows: Any, sort_key: str, type: Type[T]) -> Optional[T]:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type, row)
    return None


@dataclass
class RedditorInfo:
    banned: bool


class RedditorIndexer(IndexRunner[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str, table_adapter: DynamoAdapter):
        self._username = username.lower()
        self._writer = table_adapter
        self._steps = []

    def get_initial_run_info(self):
        return RedditorInfo(False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        raise NotImplementedError
        # return _get_listings_wrapped(run_info, self._username, "top", "year")
