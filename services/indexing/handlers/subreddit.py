import abc
from dataclasses import dataclass
from datetime import datetime, timedelta
import logging
from typing import (
    Any,
    Callable,
    Generic,
    Literal,
    Optional,
    Type,
    TypeVar,
    TypedDict,
    Union,
    cast,
)

import requests

from indexing.handlers.tasks.titles import TitleAnalysis, TitleInfo, WordFrequency
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now

# loading: bool
# display_name: str  # Should match how the subreddit is capitalized on Reddit.
# index_version: str


logger = logging.getLogger(__name__)


T = TypeVar("T")

_BEST_TIMES_SORT_KEY = "best-times"
_CREATOR_STATS_SORT_KEY = "creator-stats"
_METADATA_SORT_KEY = "metadata"
_TITLE_ANALYSIS_SORT_KEY = "title-analysis"


class SubredditBanned(Exception):
    pass


class SubredditQuarantined(Exception):
    pass


class SubredditPrivate(Exception):
    pass


class SubredditError(Exception):
    pass


class IndexingTask(Generic[T], metaclass=abc.ABCMeta):
    @abc.abstractproperty
    def name(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def failed(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def preindex(self, adapter: DynamoAdapter) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def index(self, item: dict[str, Any], rank: int) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def write_index(self, adapter: DynamoAdapter, run_info: T) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def fail(self) -> None:
        raise NotImplementedError

    # @abc.abstractmethod
    # def handle_failure(self, adapter: DynamoAdapter, run_info: T) -> None:
    #     raise NotImplementedError


@dataclass
class SubredditInfo:
    banned: bool
    private: bool
    quarantined: bool
    other_error: bool

    def couldnt_index(self):
        return self.banned or self.private or self.quarantined or self.other_error


class SubredditIndexingTask(IndexingTask[SubredditInfo], metaclass=abc.ABCMeta):
    pass


def _make_subreddit_partition_key(subreddit_name: str):
    return f"subreddit_{subreddit_name}"


class MetadataBuilderTask(SubredditIndexingTask):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._display_name = subreddit_name
        self._stats_gathered = False

    @property
    def _partition_key(self):
        return _make_subreddit_partition_key(self._subreddit_name)

    @property
    def name(self):
        return "Metadata Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter):
        adapter.update(
            {"name": "id", "value": self._partition_key},
            {"name": "sort_key", "value": _METADATA_SORT_KEY},
            values_to_update={"loading": True},
        )

    def index(self, item: dict[str, Any], rank: int):
        if not self._stats_gathered:
            self._display_name = item["subreddit"]
            self._stats_gathered = True

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        metadata_row: SubredditMetadataRow = {
            "id": self._partition_key,
            "sort_key": _METADATA_SORT_KEY,
            "loading": False,
            "last_updated": get_iso_time_string(),
            "display_name": self._display_name,
            "index_version": 1,
            "quarantined": run_info.quarantined,
            "banned": run_info.banned,
            "private": run_info.private,
            "other_error": run_info.other_error,
        }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class HeatmapBuilderTask(SubredditIndexingTask):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._heatmap = Heatmap(
            interval_in_minutes=60, date_getter=_raw_reddit_date_getter
        )
        self._failed = False

    @property
    def _partition_key(self):
        return _make_subreddit_partition_key(self._subreddit_name)

    @property
    def name(self):
        return "Heatmap Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter):
        pass

    def index(self, item: dict[str, Any], rank: int):
        self._heatmap.add_data_point(item)

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        if self.failed or run_info.couldnt_index():
            data = []
        else:
            data = self._heatmap.data
        row: SubredditTimeRow = {
            "id": self._partition_key,
            "sort_key": _BEST_TIMES_SORT_KEY,
            "heatmap_data": data,
            "best_times": [],
            "last_updated": get_iso_time_string(),
            "loading": False,
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True


class CreatorStatsTask(SubredditIndexingTask):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._creator_stats = CreatorStatistics()
        self._failed = False

    @property
    def _partition_key(self):
        return _make_subreddit_partition_key(self._subreddit_name)

    @property
    def name(self):
        return "Creator Stats Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter):
        pass

    def index(self, item: dict[str, Any], rank: int):
        self._creator_stats.add_post(item, rank)

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        if self.failed or run_info.couldnt_index():
            creators_by_score = []
            creators_by_consistency = []
        else:
            creators_by_score = self._creator_stats.creators_by_score[:20]
            creators_by_consistency = self._creator_stats.creators_by_frequency[:20]
        row: SubredditCreatorStatsRow = {
            "id": self._partition_key,
            "sort_key": _CREATOR_STATS_SORT_KEY,
            "top_twenty_creators_by_score": creators_by_score,
            "top_twenty_creators_by_consistency": creators_by_consistency,
            "top_fifty_post_titles": [],
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True


class TitleAnalysisTask(SubredditIndexingTask):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._title_analysis = TitleAnalysis()
        self._failed = False

    @property
    def _partition_key(self):
        return _make_subreddit_partition_key(self._subreddit_name)

    @property
    def name(self):
        return "Title Analysis Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter):
        pass

    def index(self, item: dict[str, Any], rank: int):
        self._title_analysis.add_title(item)

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        if self.failed or run_info.couldnt_index():
            top_titles = []
            top_words = []
            seen = 0
        else:
            top_titles = self._title_analysis.get_titles(200)
            top_words = self._title_analysis.get_word_frequencies(0.01)
            seen = self._title_analysis.seen
        row: TitleAnalysisRow = {
            "id": self._partition_key,
            "sort_key": _TITLE_ANALYSIS_SORT_KEY,
            "top_titles": top_titles,
            "top_words": top_words,
            "seen": seen,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True


class SubredditIndexer:
    def __init__(self, subreddit: str, table_adapter: DynamoAdapter):
        self._subreddit = subreddit.lower()
        self._table_adapter = table_adapter
        self._steps = [
            MetadataBuilderTask(subreddit),
            HeatmapBuilderTask(subreddit),
            CreatorStatsTask(subreddit),
            TitleAnalysisTask(subreddit),
        ]

    def index(self):
        # Pre-indexing steps
        for step in self._steps:
            try:
                step.preindex(self._table_adapter)
            except Exception:
                logger.exception(
                    "Preindex action failed for indexing step named [%s]", step.name
                )
                step.fail()

        subreddit_info = SubredditInfo(False, False, False, False)

        # Perform the indexing process
        try:
            for index, listing in enumerate(
                _get_listings(self._subreddit, "top", "year")
            ):
                for step in self._steps:
                    if step.failed:
                        continue
                    post_rank = index + 1
                    try:
                        step.index(listing, post_rank)
                    except Exception:
                        logger.exception(
                            "Index action failed for indexing step named [%s] on post ranked #[%d]",
                            step.name,
                            post_rank,
                        )
                        step.fail()
        except SubredditBanned:
            subreddit_info.banned = True
        except SubredditPrivate:
            subreddit_info.private = True
        except SubredditQuarantined:
            subreddit_info.quarantined = True
        except SubredditError:
            subreddit_info.other_error = True

        # Write out the indices
        for step in self._steps:
            try:
                step.write_index(self._table_adapter, subreddit_info)
            except Exception:
                logger.exception(
                    "Write index operation failed for step named [%s]; this may the index in an inconsistent state",
                    step.name,
                )


def _raw_reddit_date_getter(listing: dict[str, Any]):
    return _get_datetime_from_epoch(listing["created_utc"])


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


class SubredditMetadataRowFirstRun(TypedDict):
    id: str
    sort_key: Literal["metadata"]
    loading: Literal[True]


class SubredditMetadataRowFull(TypedDict):
    id: str  # "subreddit_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: str
    loading: bool
    display_name: str
    index_version: int
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


SubredditMetadataRow = Union[SubredditMetadataRowFull, SubredditMetadataRowFirstRun]


class SubredditTimeRow(TypedDict):
    id: str  # "subreddit_<subreddit_name>""
    sort_key: Literal["best-times"]
    heatmap_data: list[int]
    best_times: list[_BestTime]
    last_updated: str
    loading: bool
    index_version: int
    failed: bool


class _TopCreatorData(TypedDict):
    author: str
    score: int


class _ConsistentCreatorData(TypedDict):
    author: str
    total_posts: int


class SubredditCreatorStatsRow(TypedDict):
    id: str
    sort_key: Literal["creator-stats"]
    top_twenty_creators_by_score: list[_TopCreatorData]
    top_twenty_creators_by_consistency: list[_ConsistentCreatorData]
    top_fifty_post_titles: list[str]
    last_updated: str
    failed: bool
    index_version: int


class TitleAnalysisRow(TypedDict):
    id: str
    sort_key: Literal["title-analysis"]
    top_titles: list[TitleInfo]
    top_words: list[WordFrequency]
    seen: int
    last_updated: str
    failed: bool
    index_version: int


class SubredditHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_all_data(self, subreddit_name: str):
        (
            metadata_row,
            time_row,
            creator_stats_row,
            title_analysis_stats_row,
        ) = self._get_all_data_rows(subreddit_name.lower())

        if incomplete_status := self._index_if_necessary(
            subreddit_name, metadata_row, time_row
        ):
            return incomplete_status

        if (
            time_row is None
            or creator_stats_row is None
            or title_analysis_stats_row is None
        ):
            return {"status": "pending"}

        return {
            "status": "ready",
            "time": {
                "times": time_row["best_times"],
                "data": time_row["heatmap_data"],
            },
            "creator": {
                "highest_scoring": creator_stats_row["top_twenty_creators_by_score"],
                "most_consistent": creator_stats_row[
                    "top_twenty_creators_by_consistency"
                ],
            },
            "title": {
                "top": title_analysis_stats_row["top_titles"],
                "words": title_analysis_stats_row["top_words"],
                "total": title_analysis_stats_row["seen"],
            },
        }

    def get_time_data(self, subreddit_name: str):
        metadata_row, time_row = self._get_public_data_rows(subreddit_name.lower())

        if incomplete_status := self._index_if_necessary(
            subreddit_name, metadata_row, time_row
        ):
            return incomplete_status

        if time_row is None:
            return {"status": "pending"}

        return {
            "status": "ready",
            "times": time_row["best_times"],
            "data": time_row["heatmap_data"],
        }

    def _index_if_necessary(
        self,
        subreddit_name: str,
        metadata_row: Optional[SubredditMetadataRow],
        time_row: Optional[SubredditTimeRow],
    ):
        if not metadata_row:
            if not _does_subreddit_exist(subreddit_name):
                return {"status": "failed", "reason": "no_exist"}
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            self._queue_adapter.enqueue({"type": "subreddit", "name": subreddit_name})
            return {"status": "pending"}

        if "last_updated" in metadata_row:
            metadata_row = cast(SubredditMetadataRowFull, metadata_row)
        else:
            return {"status": "pending"}

        if metadata_row["banned"]:
            return {"status": "failed", "reason": "banned"}
        if time_row:
            last_updated = get_datetime_from_iso_string(time_row["last_updated"])
            if (last_updated + timedelta(days=30)) < now():
                self._queue_adapter.enqueue(
                    {"type": "subreddit", "name": subreddit_name}
                )
        if metadata_row["private"]:
            return {"status": "failed", "reason": "private"}
        if metadata_row["quarantined"]:
            return {"status": "failed", "reason": "quarantined"}
        if metadata_row["other_error"]:
            return {"status": "failed", "reason": "error"}

    def _get_all_data_rows(self, subreddit_name: str):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _BEST_TIMES_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _CREATOR_STATS_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _TITLE_ANALYSIS_SORT_KEY,
                },
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, SubredditTimeRow)
        raw_creator_stats_row = _find(
            results, _CREATOR_STATS_SORT_KEY, SubredditCreatorStatsRow
        )
        title_analysis_stats_row = _find(
            results, _TITLE_ANALYSIS_SORT_KEY, TitleAnalysisRow
        )

        return (
            raw_metadata_row,
            raw_time_row,
            raw_creator_stats_row,
            title_analysis_stats_row,
        )

    def _get_public_data_rows(self, subreddit_name: str):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _BEST_TIMES_SORT_KEY,
                },
            ]
        )
        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, SubredditTimeRow)

        return raw_metadata_row, raw_time_row


def _find(rows: Any, sort_key: str, type: Type[T]) -> Optional[T]:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type, row)
    return None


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
    def creators_by_score(self) -> list[_TopCreatorData]:
        return [
            {
                "author": x["author"],
                "score": x["total_score"],
            }
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_score"],
                reverse=True,
            )
            if x["author"] != "[deleted]"
        ]

    @property
    def creators_by_frequency(self) -> list[_ConsistentCreatorData]:
        return [
            {"author": x["author"], "total_posts": x["total_posts"]}
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_posts"],
                reverse=True,
            )
            if x["author"] != "[deleted]"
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
