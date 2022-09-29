import abc
from datetime import timedelta
from typing import Generic, Literal, Optional, TypeVar, TypedDict

from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, now


def index_subreddit():
    pass


# OR


T = TypeVar("T")


class Indexer(Generic[T], metaclass=abc.ABCMeta):
    def __init__(self, index_adapter: DynamoAdapter):
        pass

    def index(self, index_event: T):
        pass


class _BestTime(TypedDict):
    day: int  # 0-6
    hour: int
    minute: int


class IndexTableKeys(TypedDict):
    id: str
    sort_key: str


class SubredditTimeRow(TypedDict):
    id: str  # "subreddit_<subreddit_name>""
    sort_key: str  # "best-times"
    type: Literal["subreddit"]
    heatmap_data: list[int]
    best_times: list[_BestTime]
    last_updated: str
    loading: bool


class SubredditHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_time_data(self, subreddit_name: str):
        time_row = self._get_time_row(subreddit_name)
        if not time_row:
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
            return {"status": "pending"}
        if time_row["loading"]:
            return {"status": "pending"}
        last_updated = get_datetime_from_iso_string(time_row["last_updated"])
        if (last_updated + timedelta(days=30)) > now():
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
        return {
            "status": "ready",
            "times": time_row["best_times"],
            "data": time_row["heatmap_data"],
        }

    def _get_time_row(self, subreddit_name: str) -> Optional[SubredditTimeRow]:
        keys: IndexTableKeys = {
            "id": f"subreddit_{subreddit_name}",
            "sort_key": "best-times",
        }
        return self._table_adapter.read_typed(keys, SubredditTimeRow)
