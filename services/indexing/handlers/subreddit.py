from dataclasses import dataclass
from datetime import timedelta
from enum import Enum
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

from indexing.best import (
    get_five_best_times_for_each_weekday,
    get_ten_best_time_offsets,
)
from indexing.handlers import error
from indexing.handlers.common import raw_reddit_date_getter, SubredditInfoGetter
from indexing.handlers.operations.creator_stats import (
    CreatorInfoGetter,
)
from indexing.handlers.sources import raw_subreddit
from indexing.handlers.tasks.creator_stats import (
    BaseCreatorStatsTask,
    CreatorStatsForSubredditRow,
)
from indexing.handlers.tasks.heatmap_builder import (
    BaseHeatmapBuilderTask,
    HeatmapDataRow,
)
from indexing.handlers.tasks.ngram_builder import BaseNGramTask, NGramsRow
from indexing.handlers.tasks.top_listings import (
    BaseTopListingInfoTask,
    TopListingsDataRow,
    TopListingsIndexRow,
)
from indexing.handlers.tasks.word_analysis import BaseWordAnalysisTask, WordAnalysisRow
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


logger = logging.getLogger(__name__)


T = TypeVar("T")

_BEST_TIMES_SORT_KEY = "best-times"
_CREATOR_STATS_SORT_KEY = "creator-stats"
_METADATA_SORT_KEY = "metadata"
_TITLE_ANALYSIS_SORT_KEY = "title-analysis"
_TITLE_NGRAMS_SORT_KEY = "ngrams"
_TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


class Period(str, Enum):
    YEAR = "year"
    MONTH = "month"
    ALL_TIME = "all"


@dataclass
class SubredditInfo(RunInfoProtocol):
    banned: bool
    private: bool
    quarantined: bool
    other_error: bool

    def is_non_indexable(self):
        return self.banned or self.private or self.quarantined or self.other_error


def _make_subreddit_partition_key(subreddit_name: str, period: Period):
    return f"sr_{subreddit_name}_{period}"


class MetadataBuilderTask(IndexingTask[DynamoAdapter, dict[str, Any], SubredditInfo]):
    def __init__(self, subreddit_name: str, period: Period):
        self._subreddit_name = subreddit_name
        self._period = period
        self._failed = False
        self._display_name = subreddit_name
        self._stats_gathered = False

    @property
    def _partition_key(self):
        return _make_subreddit_partition_key(self._subreddit_name, self._period)

    @property
    def name(self):
        return "Metadata Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        if is_first_index:
            metadata_row: SubredditMetadataRow = {
                "id": self._partition_key,
                "sort_key": _METADATA_SORT_KEY,
                "loading": True,
                "last_updated": None,
                "display_name": self._display_name,
                "index_version": 1,
                "quarantined": False,
                "banned": False,
                "private": False,
                "other_error": False,
            }
            adapter.write(metadata_row)
        else:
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


class CreatorStatsPerSubredditTask(BaseCreatorStatsTask[dict[str, Any], SubredditInfo]):
    @property
    def name(self):
        return "Subreddit creator stats builder task"


class SubredditTitleNGramTask(BaseNGramTask[dict[str, Any], SubredditInfo]):
    @property
    def name(self):
        return "Subreddit title phrases task"


class SubredditIndexer(IndexRunner[DynamoAdapter, dict[str, Any], SubredditInfo]):
    def __init__(self, subreddit: str, period: Period, table_adapter: DynamoAdapter):
        self._subreddit = subreddit.lower()
        self._period = period
        self._writer = table_adapter
        self._steps = [
            MetadataBuilderTask(self._subreddit, self._period),
            SubredditHeatmapBuilderTask(
                _make_subreddit_partition_key(self._subreddit, self._period),
                _BEST_TIMES_SORT_KEY,
                raw_reddit_date_getter,
            ),
            CreatorStatsPerSubredditTask(
                _make_subreddit_partition_key(self._subreddit, self._period),
                _CREATOR_STATS_SORT_KEY,
                SubredditCreatorInfoGetter(),
            ),
            SubredditTopListingInfoTask(
                _make_subreddit_partition_key(self._subreddit, self._period),
                _TOP_LISTINGS_SORT_KEY,
                SubredditInfoGetter(),
            ),
            SubredditTitleWordFrequencyTask(
                _make_subreddit_partition_key(self._subreddit, self._period),
                _TITLE_ANALYSIS_SORT_KEY,
                lambda x: x["title"],
            ),
            SubredditTitleNGramTask(
                _make_subreddit_partition_key(self._subreddit, self._period),
                _TITLE_NGRAMS_SORT_KEY,
                lambda x: x["title"],
            ),
        ]

    def get_initial_run_info(self):
        return SubredditInfo(False, False, False, False)

    def get_data_source(
        self, run_info: SubredditInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        return _get_listings_wrapped(
            run_info, self._subreddit, "top", str(self._period)
        )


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


class SubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    loading: bool
    display_name: str
    index_version: int
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


class SubredditHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_all_data(self, subreddit_name: str, period: Period):
        (
            metadata_row,
            time_row,
            creator_stats_row,
            title_analysis_stats_row,
            top_listings_stats_row,
            title_ngrams_row,
        ) = self._get_all_data_rows(subreddit_name.lower(), period)

        if incomplete_status := self._index_if_necessary(
            subreddit_name, period, metadata_row
        ):
            return incomplete_status

        if (
            time_row is None
            or creator_stats_row is None
            or title_analysis_stats_row is None
            or top_listings_stats_row is None
            or title_ngrams_row is None
        ):
            return {"status": "pending"}

        return {
            "status": "ready",
            "time": {
                "data": time_row["heatmap_data"],
                "best": get_ten_best_time_offsets(
                    time_row["heatmap_data"], time_row["best_time_per_hour_data"]
                ),
            },
            "creator": {
                "highest_scoring": creator_stats_row["top_twenty_creators_by_score"],
                "most_consistent": creator_stats_row[
                    "top_twenty_creators_by_consistency"
                ],
            },
            "title": {
                # "top": top_listings_stats_row["top_titles"],
                "words": title_analysis_stats_row["top_words"],
                "total": title_analysis_stats_row["seen"],
                "phrases": {
                    "2": title_ngrams_row["two_grams"],
                    "3": title_ngrams_row["three_grams"],
                    "4": title_ngrams_row["four_grams"],
                    "5": title_ngrams_row["five_grams"],
                    "6": title_ngrams_row["six_grams"],
                },
            },
        }

    def get_paginated_media_posts(
        self,
        subreddit_name: str,
        period: Period,
        page_size: int,
        page_number: int,
    ):
        if page_size < 1:
            raise ValueError("Bad page size")

        if page_number < 0:
            raise ValueError("Bad page number")

        normalized_subreddit_name = subreddit_name.lower()
        metadata_row, top_posts_index_row = self._get_top_listings_index_row(
            normalized_subreddit_name, period
        )

        if incomplete_status := self._index_if_necessary(
            normalized_subreddit_name, period, metadata_row
        ):
            return incomplete_status

        if top_posts_index_row is None:
            return {"status": "pending"}

        if top_posts_index_row["media_row_count"] > 0:
            start_index = page_number * page_size

            if start_index >= top_posts_index_row["media_row_count"]:
                raise ValueError("Out of range")

            end_index = (
                min(top_posts_index_row["media_row_count"], start_index + page_size) - 1
            )

            args = QueryArgsBuilder(
                partition_key={
                    "name": "id",
                    "value": _make_subreddit_partition_key(
                        normalized_subreddit_name, period
                    ),
                },
                index_name="Secondary",
            ).between(
                "sk2",
                f"top-listings_m{start_index:04}",
                f"top-listings_m{end_index:04}",
            )
            query_result = self._table_adapter.query(args)
            items = cast(list[TopListingsDataRow], query_result["Items"])
            if end_index + 1 < top_posts_index_row["media_row_count"]:
                next = end_index + 1
            else:
                next = None
        else:
            items = []
            next = None

        ret: dict[str, Any] = {
            "status": "ready",
            "data": [item["data"] for item in items],
        }

        if next:
            ret["next"] = next

        return ret

    def get_all_best_time_data(
        self, subreddit_name: str, period: Period, timezone: str
    ):
        metadata_row, time_row = self._get_public_data_rows(
            subreddit_name.lower(), period
        )

        if incomplete_status := self._index_if_necessary(
            subreddit_name, period, metadata_row
        ):
            return incomplete_status

        if time_row is None:
            return {"status": "pending"}

        return {
            "status": "ready",
            "times": get_five_best_times_for_each_weekday(
                time_row["heatmap_data"], time_row["best_time_per_hour_data"], timezone
            ),
        }

    def get_raw_time_data(self, subreddit_name: str, period: Period):
        metadata_row, time_row = self._get_public_data_rows(
            subreddit_name.lower(), period
        )

        if self._index_if_necessary(subreddit_name, period, metadata_row):
            return None

        if time_row is None:
            return None

        return time_row

    def force_request_indexing(self, subreddit_name: str, period: Period):
        metadata_row = self._get_metadata_row(subreddit_name, period)
        result = self._index_if_necessary(subreddit_name.lower(), period, metadata_row)
        if result is None:
            return "ready"
        return result["status"]

    def _index_if_necessary(
        self,
        subreddit_name: str,
        period: Period,
        metadata_row: Optional[SubredditMetadataRow],
    ):
        if not metadata_row:
            if not raw_subreddit.does_subreddit_exist(subreddit_name):
                return {"status": "failed", "reason": "no_exist"}
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            self._request_indexing(subreddit_name, period, first_index=True)
            return {"status": "pending"}

        # If last_updated is non-null in metadata_row, it means a full index has been completed
        if not metadata_row["last_updated"]:
            return {"status": "pending"}

        if metadata_row["banned"]:
            return {"status": "failed", "reason": "banned"}

        last_updated = get_datetime_from_iso_string(metadata_row["last_updated"])
        if now() > (last_updated + timedelta(days=30)):
            self._request_indexing(subreddit_name, period)

        if metadata_row["private"]:
            return {"status": "failed", "reason": "private"}
        if metadata_row["quarantined"]:
            return {"status": "failed", "reason": "quarantined"}
        if metadata_row["other_error"]:
            return {"status": "failed", "reason": "error"}

    def _get_all_data_rows(self, subreddit_name: str, period: Period):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _BEST_TIMES_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _CREATOR_STATS_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _TITLE_ANALYSIS_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _TOP_LISTINGS_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _TITLE_NGRAMS_SORT_KEY,
                },
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, HeatmapDataRow)
        raw_creator_stats_row = _find(
            results, _CREATOR_STATS_SORT_KEY, CreatorStatsForSubredditRow
        )
        title_analysis_stats_row = _find(
            results, _TITLE_ANALYSIS_SORT_KEY, WordAnalysisRow
        )
        top_listings_stats_row = _find(
            results, _TOP_LISTINGS_SORT_KEY, TopListingsIndexRow
        )
        title_ngrams_row = _find(results, _TITLE_NGRAMS_SORT_KEY, NGramsRow)

        return (
            raw_metadata_row,
            raw_time_row,
            raw_creator_stats_row,
            title_analysis_stats_row,
            top_listings_stats_row,
            title_ngrams_row,
        )

    def _get_top_listings_index_row(self, subreddit_name: str, period: Period):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _TOP_LISTINGS_SORT_KEY,
                },
            ]
        )
        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        top_listings_index_row = _find(
            results, _TOP_LISTINGS_SORT_KEY, TopListingsIndexRow
        )
        return raw_metadata_row, top_listings_index_row

    def _get_public_data_rows(self, subreddit_name: str, period: Period):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": _BEST_TIMES_SORT_KEY,
                },
            ]
        )
        raw_metadata_row = _find(results, _METADATA_SORT_KEY, SubredditMetadataRow)
        raw_time_row = _find(results, _BEST_TIMES_SORT_KEY, HeatmapDataRow)

        return raw_metadata_row, raw_time_row

    def _get_metadata_row(self, subreddit_name: str, period: Period):
        row = self._table_adapter.read(
            {
                "name": "id",
                "value": _make_subreddit_partition_key(subreddit_name, period),
            },
            {"name": "sort_key", "value": _METADATA_SORT_KEY},
        )
        return cast(Optional[SubredditMetadataRow], row)

    def _request_indexing(
        self, subreddit_name: str, period: Period, *, first_index: bool = False
    ):
        self._queue_adapter.enqueue(
            {
                "type": SUBREDDIT_QUEUE_EVENT_TYPE,
                "name": subreddit_name,
                "period": period,
                "first_index": first_index,
            }
        )


def _find(rows: Any, sort_key: str, type: Type[T]) -> Optional[T]:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type, row)
    return None


class SubredditCreatorInfoGetter(CreatorInfoGetter[dict[str, Any]]):
    def get_author(self, item: dict[str, Any]):
        return item["author"]

    def get_score(self, item: dict[str, Any]):
        return item["score"]

    def get_flair_text(self, item: dict[str, Any]):
        return item.get("author_flair_text")

    def get_nsfw(self, item: dict[str, Any]):
        return item["over_18"]
