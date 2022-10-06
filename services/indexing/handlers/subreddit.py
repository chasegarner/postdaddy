import abc
import contextlib
from dataclasses import dataclass
from datetime import datetime, timedelta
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

from indexing.handlers import error
from indexing.handlers.operations.creator_stats import (
    ConsistentCreatorData,
    CreatorStatisticsPerSubreddit,
    TopCreatorData,
)
from indexing.handlers.operations.top_listings import InfoGetter
from indexing.handlers.sources import raw_subreddit
from indexing.handlers.tasks.heatmap_builder import (
    BaseHeatmapBuilderTask,
    HeatmapDataRow,
)
from indexing.handlers.tasks.top_listings import BaseTopListingInfoTask, TopListingsRow
from indexing.handlers.tasks.word_analysis import BaseWordAnalysisTask, WordAnalysisRow
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


logger = logging.getLogger(__name__)


T = TypeVar("T")

_BEST_TIMES_SORT_KEY = "best-times"
_CREATOR_STATS_SORT_KEY = "creator-stats"
_METADATA_SORT_KEY = "metadata"
_TITLE_ANALYSIS_SORT_KEY = "title-analysis"
_TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


@dataclass
class SubredditInfo(RunInfoProtocol):
    banned: bool
    private: bool
    quarantined: bool
    other_error: bool

    def is_non_indexable(self):
        return self.banned or self.private or self.quarantined or self.other_error


class SubredditIndexingTask(
    IndexingTask[DynamoAdapter, dict[str, Any], SubredditInfo], metaclass=abc.ABCMeta
):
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

    def index(self, item: dict[str, Any], position: int):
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


class SubredditHeatmapBuilderTask(
    BaseHeatmapBuilderTask[dict[str, Any], SubredditInfo]
):
    @property
    def name(self):
        return "Subreddit heatmap builder task"


class SubredditTopListingInfoTask(
    BaseTopListingInfoTask[dict[str, Any], SubredditInfo]
):
    @property
    def name(self):
        return "Subreddit top listings builder task"


class SubredditTitleWordFrequencyTask(
    BaseWordAnalysisTask[dict[str, Any], SubredditInfo]
):
    @property
    def name(self):
        return "Subreddit heatmap builder task"


class CreatorStatsTask(SubredditIndexingTask):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._creator_stats = CreatorStatisticsPerSubreddit()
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

    def index(self, item: dict[str, Any], position: int):
        self._creator_stats.add_post(item, position + 1)

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        if self.failed or run_info.is_non_indexable():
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


class SubredditIndexer(IndexRunner[DynamoAdapter, dict[str, Any], SubredditInfo]):
    def __init__(self, subreddit: str, table_adapter: DynamoAdapter):
        self._subreddit = subreddit.lower()
        self._writer = table_adapter
        self._steps = [
            MetadataBuilderTask(subreddit),
            SubredditHeatmapBuilderTask(
                _make_subreddit_partition_key(subreddit),
                _BEST_TIMES_SORT_KEY,
                _raw_reddit_date_getter,
            ),
            CreatorStatsTask(subreddit),
            SubredditTopListingInfoTask(
                _make_subreddit_partition_key(subreddit),
                _TOP_LISTINGS_SORT_KEY,
                SubredditInfoGetter(),
            ),
            SubredditTitleWordFrequencyTask(
                _make_subreddit_partition_key(subreddit),
                _TITLE_ANALYSIS_SORT_KEY,
                lambda x: x["title"],
            ),
        ]

    def get_initial_run_info(self):
        return SubredditInfo(False, False, False, False)

    def get_data_source(
        self, run_info: SubredditInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        return _get_listings_wrapped(run_info, self._subreddit, "top", "year")


def _raw_reddit_date_getter(listing: dict[str, Any]):
    return _get_datetime_from_epoch(listing["created_utc"])


def _get_listings_wrapped(
    run_info: SubredditInfo, subreddit: str, category: str, timeframe: str
):
    try:
        yield from raw_subreddit.get_listings(subreddit, category, timeframe)
    except error.SubredditBanned:
        run_info.banned = True
    except error.SubredditPrivate:
        run_info.private = True
    except error.SubredditQuarantined:
        run_info.quarantined = True
    except error.SubredditError:
        run_info.other_error = True


def _get_datetime_from_epoch(epoch: Union[int, float]):
    return datetime.utcfromtimestamp(int(epoch))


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


class SubredditCreatorStatsRow(TypedDict):
    id: str
    sort_key: Literal["creator-stats"]
    top_twenty_creators_by_score: list[TopCreatorData]
    top_twenty_creators_by_consistency: list[ConsistentCreatorData]
    top_fifty_post_titles: list[str]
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
            top_listings_stats_row,
        ) = self._get_all_data_rows(subreddit_name.lower())

        if incomplete_status := self._index_if_necessary(subreddit_name, metadata_row):
            return incomplete_status

        if (
            time_row is None
            or creator_stats_row is None
            or title_analysis_stats_row is None
            or top_listings_stats_row is None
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
                "top": top_listings_stats_row["top_titles"],
                "words": title_analysis_stats_row["top_words"],
                "total": title_analysis_stats_row["seen"],
            },
        }

    def get_time_data(self, subreddit_name: str):
        metadata_row, time_row = self._get_public_data_rows(subreddit_name.lower())

        if incomplete_status := self._index_if_necessary(subreddit_name, metadata_row):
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
    ):
        if not metadata_row:
            if not raw_subreddit.does_subreddit_exist(subreddit_name):
                return {"status": "failed", "reason": "no_exist"}
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            self._request_indexing(subreddit_name)
            return {"status": "pending"}

        # If last_updated is in metadata_row, it means a full index has been completed
        if "last_updated" in metadata_row:
            metadata_row = cast(SubredditMetadataRowFull, metadata_row)
        else:
            return {"status": "pending"}

        if metadata_row["banned"]:
            return {"status": "failed", "reason": "banned"}

        last_updated = get_datetime_from_iso_string(metadata_row["last_updated"])
        if now() > (last_updated + timedelta(days=30)):
            self._request_indexing(subreddit_name)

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
                {
                    "id": _make_subreddit_partition_key(subreddit_name),
                    "sort_key": _TOP_LISTINGS_SORT_KEY,
                },
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, HeatmapDataRow)
        raw_creator_stats_row = _find(
            results, _CREATOR_STATS_SORT_KEY, SubredditCreatorStatsRow
        )
        title_analysis_stats_row = _find(
            results, _TITLE_ANALYSIS_SORT_KEY, WordAnalysisRow
        )
        top_listings_stats_row = _find(results, _TOP_LISTINGS_SORT_KEY, TopListingsRow)

        return (
            raw_metadata_row,
            raw_time_row,
            raw_creator_stats_row,
            title_analysis_stats_row,
            top_listings_stats_row,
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
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, HeatmapDataRow)

        return raw_metadata_row, raw_time_row

    def _request_indexing(self, subreddit_name: str):
        self._queue_adapter.enqueue(
            {"type": SUBREDDIT_QUEUE_EVENT_TYPE, "name": subreddit_name}
        )


def _find(rows: Any, sort_key: str, type: Type[T]) -> Optional[T]:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type, row)
    return None


class SubredditInfoGetter(InfoGetter[dict[str, Any]]):
    def get_title(self, item: dict[str, Any]):
        return item["title"]

    def get_author(self, item: dict[str, Any]):
        return item["author"]

    def get_score(self, item: dict[str, Any]):
        return item["score"]

    def get_source(self, item: dict[str, Any]):
        source: Optional[str] = item.get("url_overridden_by_dest", None)
        if (
            source
            and source.startswith("https://i.redd.it/")
            and source.endswith(".gif")
        ):
            with contextlib.suppress(AttributeError, KeyError, IndexError):
                source = item["preview"]["images"][0]["variants"]["mp4"]["source"][
                    "url"
                ]
                if source:
                    source = source.replace("&amp;", "&")
        return source

    def get_permalink(self, item: dict[str, Any]):
        return item["permalink"]

    def get_nsfw(self, item: dict[str, Any]):
        return item["over_18"]
