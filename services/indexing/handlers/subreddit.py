import abc
from datetime import datetime, timedelta
from typing import (
    Any,
    Callable,
    Generic,
    Literal,
    Optional,
    TypeVar,
    TypedDict,
    Union,
    cast,
)

import requests

from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now

# loading: bool
# display_name: str  # Should match how the subreddit is capitalized on Reddit.
# index_version: str


class SubredditBanned(Exception):
    pass


class SubredditQuarantined(Exception):
    pass


class SubredditPrivate(Exception):
    pass


class SubredditError(Exception):
    pass


def index_subreddit(subreddit_name: str, table_adapter: DynamoAdapter):
    table_adapter.update(
        {"name": "id", "value": f"subreddit_{subreddit_name}"},
        {"name": "sort_key", "value": "best-times"},
        {"loading": True},
    )

    banned = False
    private = False
    quarantined = False
    other_error = False

    try:
        heatmap_data = _build_heatmap_non_praw(subreddit_name, "top", "year")
    except SubredditBanned:
        banned = True
        heatmap_data = []
    except SubredditPrivate:
        private = True
        heatmap_data = []
    except SubredditQuarantined:
        quarantined = True
        heatmap_data = []
    except SubredditError:
        other_error = True
        heatmap_data = []

    subreddit_name = subreddit_name.lower()
    row: SubredditTimeRow = {
        "id": f"subreddit_{subreddit_name}",
        "sort_key": "best-times",
        "type": "subreddit",
        "heatmap_data": heatmap_data,
        "best_times": [],
        "last_updated": get_iso_time_string(),
        "loading": False,
        "display_name": _get_display_name(subreddit_name),
        "index_version": 1,
        "banned": banned,
        "quarantined": quarantined,
        "private": private,
        "other_error": other_error,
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


def _raw_reddit_date_getter(listing: dict[str, Any]):
    return _get_datetime_from_epoch(listing["created_utc"])


def _build_heatmap_non_praw(subreddit: str, category: str, timeframe: str):
    map = Heatmap(interval_in_minutes=60, date_getter=_raw_reddit_date_getter)

    for listing in _get_listings(subreddit, category, timeframe):
        map.add_data_point(listing)

    return map.data


def _get_listings(subreddit: str, category: str, timeframe: str):
    after: Optional[str] = None
    current_id: Optional[str] = None
    for _ in range(10):
        part = _get_request_part(subreddit, category, timeframe, 100, after)
        try:
            for item in part["data"]["children"]:
                yield item["data"]
                current_id = item["data"]["id"]
        except KeyError:
            if _is_private_subreddit(part):
                raise SubredditPrivate
            elif _is_banned_subreddit(part):
                raise SubredditBanned
            elif _is_quarantined_subreddit(part):
                raise SubredditQuarantined
            elif _is_other_error(part):
                raise SubredditError
            else:
                raise
        after = current_id


def _get_request_part(
    subreddit: str, category: str, timeframe: str, limit: int, after: Optional[str]
):
    return _get_request(subreddit, category, timeframe, limit, after).json()


def _get_request(
    subreddit: str, category: str, timeframe: str, limit: int, after: Optional[str]
):
    if after:
        after_param = f"&after=t3_{after}"
    else:
        after_param = ""

    with requests.get(
        f"https://www.reddit.com/r/{subreddit}/{category}/.json?t={timeframe}&limit={limit}{after_param}",
        headers={"User-Agent": "web:agent-for-reddit-stats:v0.1.0 (by /u/chasegarner)"},
        allow_redirects=False,
    ) as page:
        return page


def _get_datetime_from_epoch(epoch: Union[int, float]):
    return datetime.utcfromtimestamp(int(epoch))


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
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool
    # status: "not_found"


class SubredditHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_time_data(self, subreddit_name: str):
        # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
        # A queue with a de-dup ID would fix that easily
        time_row = self._get_time_row(subreddit_name)
        if not time_row:
            if not _does_subreddit_exist(subreddit_name):
                return {"status": "failed", "reason": "no_exist"}
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
            return {"status": "pending"}
        if time_row["loading"] and time_row.get("heatmap_data") is None:
            return {"status": "pending"}
        if time_row["banned"]:
            return {"status": "failed", "reason": "banned"}
        last_updated = get_datetime_from_iso_string(time_row["last_updated"])
        if (last_updated + timedelta(days=30)) < now():
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
        if time_row["private"]:
            return {"status": "failed", "reason": "private"}
        if time_row["quarantined"]:
            return {"status": "failed", "reason": "quarantined"}
        if time_row["other_error"]:
            return {"status": "failed", "reason": "error"}
        return {
            "status": "ready",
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


def _does_subreddit_exist(subreddit_name: str):
    response = _get_request(subreddit_name, "top", "year", limit=1, after=None)
    try:
        data = response.json()
    except requests.exceptions.JSONDecodeError:
        return False
    does_not_exist = (
        response.status_code == 404
        and data["message"] == "Not Found"
        and data.get("reason", None) is None
    )
    return not does_not_exist


def _is_banned_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "banned" and data["error"] == 404
    except:
        return False


def _is_private_subreddit(data: dict[str, Any]):
    try:
        return (data["reason"] == "private" or data["reason"] == "gold_only") and data[
            "error"
        ] == 403
    except:
        return False


def _is_quarantined_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "quarantined" and data["error"] == 403
    except:
        return False


def _is_other_error(data: dict[str, Any]):
    try:
        return data["error"] is not None
    except:
        return False


class Heatmap(Generic[T]):

    _MINUTES_IN_A_DAY = 1440

    def __init__(
        self,
        *,
        interval_in_minutes: int,
        date_getter: Callable[[T], datetime],
        initial_data: Optional[list[int]] = None,
    ):
        self._heatmap_data: list[int] = [] if initial_data is None else initial_data
        self._interval_in_minutes = interval_in_minutes
        self._date_getter = date_getter

        if not initial_data:
            for _ in range(7 * (self._MINUTES_IN_A_DAY // interval_in_minutes)):
                self._heatmap_data.append(0)

    @property
    def data(self):
        return self._heatmap_data

    def add_data_point(self, item: T):
        date = self._date_getter(item)
        offset = self._get_offset_from_date(date)
        self._heatmap_data[offset] += 1

    def _get_offset_from_date(self, dt: datetime):
        dt = dt.replace(second=0, microsecond=0)

        day_of_week = dt.weekday()  # Note that 0 is Monday
        offset_within_day = (dt.minute + (dt.hour * 60)) // self._interval_in_minutes

        return (
            day_of_week * (self._MINUTES_IN_A_DAY // self._interval_in_minutes)
        ) + offset_within_day

    def consolidate(self, new_interval: int):
        if new_interval <= self._interval_in_minutes:
            raise ValueError("Heatmap cannot be consolidated to a lesser interval")

        x = new_interval // self._interval_in_minutes
        new_map: list[int] = []

        for y in range(len(self._heatmap_data) // x):
            new_map.append(0)
            for i in range(x):
                new_map[y] += self._heatmap_data[i + (y * x)]

        return Heatmap[T](
            initial_data=new_map,
            interval_in_minutes=new_interval,
            date_getter=self._date_getter,
        )


class _CreatorStats(TypedDict):
    author: str
    total_score: int
    total_posts: int
    post_ranks: list[int]
    has_assigned_flair: bool
    verified: bool


class CreatorStatistics:
    def __init__(self):
        self._raw_stats: dict[str, _CreatorStats] = {}
        self._users_with_flair_count = 0
        self._users_with_verified_count = 0

    @property
    def number_of_users_with_flair(self):
        return self._users_with_flair_count

    @property
    def number_of_users_with_verified_flair(self):
        return self._users_with_verified_count

    @property
    def creators_by_score(self):
        return [
            x
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_score"],
                reverse=True,
            )
        ]

    @property
    def creators_by_frequency(self):
        return [
            x
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_posts"],
                reverse=True,
            )
        ]

    def add_post(self, post: dict[str, Any], rank: int):
        if post["author"] not in self._raw_stats:
            self._raw_stats[post["author"]] = {
                "author": post["author"],
                "total_score": 0,
                "total_posts": 0,
                "post_ranks": [],
                "verified": False,
                "has_assigned_flair": False,
            }
        stats = self._raw_stats[post["author"]]
        stats["total_score"] += post["score"]
        stats["total_posts"] += 1
        stats["post_ranks"].append(rank)
        user_flair = post.get("author_flair_text")
        if user_flair is not None:
            stats["has_assigned_flair"] = True
            self._users_with_flair_count += 1
            if _is_likely_verification_flair(user_flair):
                self._users_with_verified_count += 1
                stats["verified"] = True


def _is_likely_verification_flair(flair_text: str):
    flair_text = flair_text.lower()
    if "verified" in flair_text or "approved" in flair_text:
        return True
    if flair_text == "ver" or flair_text == "vreq" or flair_text == ".":
        return True
    return False
