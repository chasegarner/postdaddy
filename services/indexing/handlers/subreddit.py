import abc
from datetime import datetime, timedelta
from typing import Generic, Literal, Optional, TypeVar, TypedDict, Union, cast

import requests

from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now

# loading: bool
# display_name: str  # Should match how the subreddit is capitalized on Reddit.
# index_version: str


def index_subreddit(subreddit_name: str, table_adapter: DynamoAdapter):
    table_adapter.update(
        {"name": "id", "value": f"subreddit_{subreddit_name}"},
        {"name": "sort_key", "value": "best-times"},
        {"loading": True},
    )
    subreddit_name = subreddit_name.lower()
    row: SubredditTimeRow = {
        "id": f"subreddit_{subreddit_name}",
        "sort_key": "best-times",
        "type": "subreddit",
        "heatmap_data": _build_heatmap_non_praw(subreddit_name, "top", "year"),
        "best_times": [],
        "last_updated": get_iso_time_string(),
        "loading": False,
        "display_name": _get_display_name(subreddit_name),
        "index_version": 1,
    }
    table_adapter.write(row)


def _get_display_name(subreddit_name: str):
    with requests.get(
        f"https://www.reddit.com/r/{subreddit_name}/about.json"
    ) as response:
        data = response.json()
    try:
        return data["data"]["display_name"]
    except KeyError:
        return "error"


def _build_heatmap_non_praw(subreddit: str, category: str, timeframe: str):
    heatmap_data: list[int] = []

    for _ in range(7 * 24):
        heatmap_data.append(0)

    # part = _get_request_part(subreddit, category, timeframe, limit=100, after=None)

    for listing in _get_listings(subreddit, category, timeframe):
        offset = _get_offset_for_post_date(listing["created_utc"])
        heatmap_data[offset] += 1

    return heatmap_data


def _get_listings(subreddit: str, category: str, timeframe: str):
    after: Optional[str] = None
    current_id: Optional[str] = None
    for _ in range(10):
        part = _get_request_part(subreddit, category, timeframe, 100, after)
        for item in part["data"]["children"]:
            yield item["data"]
            current_id = item["data"]["id"]
        after = current_id


def _get_offset_for_post_date(date: int):
    dt = _get_datetime_from_epoch(date)
    dt = dt.replace(minute=0, second=0, microsecond=0)

    day_of_week = dt.weekday()  # Note that 0 is Monday
    hour = dt.hour

    return (day_of_week * 24) + hour


def _get_request_part(
    subreddit: str, category: str, timeframe: str, limit: int, after: Optional[str]
):
    if after:
        after_param = f"&after=t3_{after}"
    else:
        after_param = ""

    with requests.get(
        f"https://www.reddit.com/r/{subreddit}/{category}/.json?t={timeframe}&limit={limit}{after_param}",
        headers={"User-Agent": "web:agent-for-reddit-stats:v0.1.0 (by /u/chasegarner)"},
    ) as page:
        return page.json()


def _get_datetime_from_epoch(epoch: Union[int, float]):
    return datetime.fromtimestamp(int(epoch))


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
    display_name: str  # Should match how the subreddit is capitalized on Reddit.
    index_version: int


class SubredditHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_time_data(self, subreddit_name: str):
        time_row = self._get_time_row(subreddit_name)
        if not time_row:
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
            return {"data_status": "pending"}
        if time_row["loading"] and time_row.get("heatmap_data") is None:
            return {"data_status": "pending"}
        last_updated = get_datetime_from_iso_string(time_row["last_updated"])
        if (last_updated + timedelta(days=30)) > now():
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
        return {
            "data_status": "ready",
            "times": time_row["best_times"],
            "data": time_row["heatmap_data"],
        }

    def _get_time_row(self, subreddit_name: str) -> Optional[SubredditTimeRow]:
        result = cast(
            Optional[SubredditTimeRow],
            self._table_adapter.read(
                {"name": "id", "value": f"subreddit_{subreddit_name}"},
                {"name": "sort_key", "value": "best-times"},
            ),
        )
        return result
