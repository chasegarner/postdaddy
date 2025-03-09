import abc
from collections.abc import Iterator
from dataclasses import KW_ONLY, dataclass
from datetime import timedelta
import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict, TypeVar, cast

from indexing.handlers.common import (
    CommentInfoGetter,
    SubredditInfoGetter,
    raw_reddit_date_getter,
)
from indexing.handlers.sources import raw_redditor
from indexing.handlers.tasks.heatmap_builder import (
    BaseHeatmapBuilderTask,
    HeatmapDataRow,
)
from indexing.handlers.tasks.top_listings import (
    BaseTopListingInfoTask,
    TopListingsIndexRow,
)
from indexing.handlers.tasks.word_analysis import BaseWordAnalysisTask, WordAnalysisRow
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.aws.dynamo import DynamoAdapter
from shared.aws.sqs import SqsAdapter
from shared.date import get_datetime_from_iso_string, get_iso_time_string, now

T = TypeVar("T")

# TODO (PD-18): Add this to dynamic config when adding Redditor insights
_REDDITOR_REINDEXING_TIME_PERIOD: Final = timedelta(days=3)

_COMMENT_TIMES_SORT_KEY: Final = "comment-times"
_COMMENT_WORD_ANALYSIS_SORT_KEY: Final = "comment-word-analysis"
_METADATA_SORT_KEY: Final = "metadata"
_POST_TIMES_SORT_KEY: Final = "post-times"
_POST_TITLE_ANALYSIS_SORT_KEY: Final = "post-title-analysis"
_TOP_COMMENTS_SORT_KEY: Final = "top-comments"
_TOP_POSTS_SORT_KEY: Final = "top-posts"
COMMENTS_QUEUE_EVENT_TYPE: Final = "redditor_comments"
POSTS_QUEUE_EVENT_TYPE: Final = "redditor_posts"


logger: Final = logging.getLogger(__name__)


class RedditorMetadataRow(TypedDict):
    id: ReadOnly[str]  # "redditor_<username>"
    sort_key: ReadOnly[Literal["metadata"]]
    last_updated: ReadOnly[str | None]
    last_attempt: ReadOnly[str | None]
    comments_loaded: ReadOnly[bool]
    posts_loaded: ReadOnly[bool]
    display_name: ReadOnly[str]
    index_version: ReadOnly[int]


def _make_redditor_partition_key(username: str):
    return f"redditor_{username}"


class FailedRedditorDataResponse(TypedDict):
    status: Literal["failed"]
    reason: Literal["no_exist", "suspended"]


class PendingRedditorDataResponse(TypedDict):
    status: Literal["pending"]


class ReadyRedditorDataResponse(TypedDict):
    status: Literal["ready"]
    comments: Any
    posts: Any


class UnavailableRedditorDataResponse(TypedDict):
    status: Literal["unavailable"]


RedditorDataResponse = (
    FailedRedditorDataResponse
    | PendingRedditorDataResponse
    | ReadyRedditorDataResponse
    | UnavailableRedditorDataResponse
)


class RedditorHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
        *,
        allow_new_indexing: bool,
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter
        self._allow_new_indexing = allow_new_indexing

    def get_all_data(self, username: str) -> RedditorDataResponse:
        (
            metadata_row,
            post_times_row,
            top_posts_row,
            post_title_analysis_row,
            comment_times_row,
            comment_word_analysis_row,
            top_comments_row,
        ) = self._get_all_data_rows(username.lower())

        if incomplete_status := self._index_if_necessary(username, metadata_row):
            return incomplete_status

        # TODO (PD-18): Support partial completion...
        index_status = "ready"

        if (
            metadata_row is None
            or post_times_row is None
            or top_posts_row is None
            or post_title_analysis_row is None
            or comment_times_row is None
            or comment_word_analysis_row is None
            or top_comments_row is None
        ):
            return {"status": "pending"}

        return {
            "status": index_status,
            "comments": {
                "by_subreddit": None,
                "time": comment_times_row["heatmap_data"],
                "words": comment_word_analysis_row["top_words"],
                # "top": top_comments_row["top_titles"],
                "total": comment_word_analysis_row["seen"],
                "last_updated": None,
            },
            "posts": {
                "by_subreddit": None,
                "time": post_times_row["heatmap_data"],
                "words": post_title_analysis_row["top_words"],
                # "top": top_posts_row["top_titles"],
                "total": post_title_analysis_row["seen"],
                "last_updated": metadata_row["last_updated"],
            },
        }

    def _index_if_necessary(
        self,
        username: str,
        metadata_row: RedditorMetadataRow | None,
    ) -> (
        FailedRedditorDataResponse
        | PendingRedditorDataResponse
        | UnavailableRedditorDataResponse
        | None
    ):
        if not metadata_row:
            if not self._allow_new_indexing:
                return {"status": "unavailable"}
            status = raw_redditor.get_redditor_status(username)
            if status == raw_redditor.AccountStatus.NOEXIST_OR_SHADOWBANNED:
                return {"status": "failed", "reason": "no_exist"}
            elif status == raw_redditor.AccountStatus.SUSPENDED:
                return {"status": "failed", "reason": "suspended"}
            self._request_indexing(username, first_index=True)
            return {"status": "pending"}

        if not self._allow_new_indexing:
            return None

        if last_updated := metadata_row["last_updated"]:
            last_updated = get_datetime_from_iso_string(last_updated)
            if now() > (last_updated + _REDDITOR_REINDEXING_TIME_PERIOD):
                status = raw_redditor.get_redditor_status(username)
                if status == raw_redditor.AccountStatus.NOEXIST_OR_SHADOWBANNED:
                    return {"status": "failed", "reason": "no_exist"}
                elif status == raw_redditor.AccountStatus.SUSPENDED:
                    return {"status": "failed", "reason": "suspended"}
                self._request_indexing(username)
                return None
            return None
        return None

    def _get_all_data_rows(self, username: str):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _METADATA_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _POST_TIMES_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _TOP_POSTS_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _POST_TITLE_ANALYSIS_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _COMMENT_TIMES_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _COMMENT_WORD_ANALYSIS_SORT_KEY,
                },
                {
                    "id": _make_redditor_partition_key(username),
                    "sort_key": _TOP_COMMENTS_SORT_KEY,
                },
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, RedditorMetadataRow)
        raw_post_times_row = _find(results, _POST_TIMES_SORT_KEY, HeatmapDataRow)
        top_posts_row = _find(results, _TOP_POSTS_SORT_KEY, TopListingsIndexRow)
        title_analysis_row = _find(
            results, _POST_TITLE_ANALYSIS_SORT_KEY, WordAnalysisRow
        )
        comment_times_row = _find(results, _COMMENT_TIMES_SORT_KEY, HeatmapDataRow)
        comment_word_analysis_row = _find(
            results, _COMMENT_WORD_ANALYSIS_SORT_KEY, WordAnalysisRow
        )
        top_comments_row = _find(results, _TOP_COMMENTS_SORT_KEY, TopListingsIndexRow)

        return (
            raw_metadata_row,
            raw_post_times_row,
            top_posts_row,
            title_analysis_row,
            comment_times_row,
            comment_word_analysis_row,
            top_comments_row,
        )

    def _request_indexing(self, username: str, *, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": COMMENTS_QUEUE_EVENT_TYPE,
                "name": username,
                "first_index": first_index,
            },
        )
        self._queue_adapter.enqueue(
            {
                "type": POSTS_QUEUE_EVENT_TYPE,
                "name": username,
                "first_index": first_index,
            },
        )


def _find(rows: Any, sort_key: str, type_: type[T]) -> T | None:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type_, row)
    return None


@dataclass(frozen=True)
class RedditorInfo(RunInfoProtocol):
    _: KW_ONLY
    banned: bool

    def is_non_indexable(self):
        return False


class RedditorCommentIndexer(IndexRunner[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str, table_adapter: DynamoAdapter):
        self._username = username.lower()
        self._writer = table_adapter
        partition_key = _make_redditor_partition_key(self._username)
        self._steps = [
            CommentsMetadataBuilderTask(self._username),
            RedditorHeatmapBuilderTask(
                partition_key, _COMMENT_TIMES_SORT_KEY, raw_reddit_date_getter
            ),
            RedditorTopListingInfoTask(
                partition_key, _TOP_COMMENTS_SORT_KEY, CommentInfoGetter()
            ),
            RedditorTitleWordFrequencyTask(
                partition_key,
                _COMMENT_WORD_ANALYSIS_SORT_KEY,
                lambda x: x["body"],
            ),
        ]

    def get_initial_run_info(self):
        return RedditorInfo(banned=False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Iterator[dict[str, Any]] | None:
        return raw_redditor.get_comments(self._username, "top", "year")


class RedditorPostIndexer(IndexRunner[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str, table_adapter: DynamoAdapter):
        self._username = username.lower()
        self._writer = table_adapter
        partition_key = _make_redditor_partition_key(self._username)
        self._steps = [
            PostsMetadataBuilderTask(self._username),
            RedditorHeatmapBuilderTask(
                partition_key, _POST_TIMES_SORT_KEY, raw_reddit_date_getter
            ),
            RedditorTopListingInfoTask(
                partition_key, _TOP_POSTS_SORT_KEY, SubredditInfoGetter()
            ),
            RedditorTitleWordFrequencyTask(
                partition_key,
                _POST_TITLE_ANALYSIS_SORT_KEY,
                lambda x: x["title"],
            ),
        ]

    def get_initial_run_info(self):
        return RedditorInfo(banned=False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Iterator[dict[str, Any]] | None:
        return raw_redditor.get_posts(self._username, "top", "year")


class MetadataBuilderTask(
    IndexingTask[DynamoAdapter, dict[str, Any], RedditorInfo], metaclass=abc.ABCMeta
):
    def __init__(self, username: str):
        self._username = username
        self._failed = False
        self._display_name = username
        self._stats_gathered = False

    @property
    @abc.abstractmethod
    def _row_name(self) -> str:
        raise NotImplementedError

    @property
    def _partition_key(self):
        return _make_redditor_partition_key(self._username)

    @property
    def name(self):
        return "Metadata Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        if is_first_index:
            metadata_row: RedditorMetadataRow = {
                "id": self._partition_key,
                "sort_key": _METADATA_SORT_KEY,
                "comments_loaded": False,
                "posts_loaded": False,
                "last_updated": None,
                "display_name": self._display_name,
                "index_version": 1,
                "last_attempt": get_iso_time_string(),
            }
            adapter.write(metadata_row)

    def index(self, item: dict[str, Any], position: int):
        if not self._stats_gathered:
            self._display_name = item["author"]
            self._stats_gathered = True

    def write_index(self, adapter: DynamoAdapter, run_info: RedditorInfo):
        adapter.write(
            {
                "id": self._partition_key,
                "sort_key": _METADATA_SORT_KEY,
                self._row_name: True,
                "last_updated": get_iso_time_string(),
                "display_name": self._display_name,
                "last_attempt": None,
            }
        )

    def fail(self):
        self._failed = True


class CommentsMetadataBuilderTask(MetadataBuilderTask):
    @property
    def _row_name(self):
        return "comments_loaded"


class PostsMetadataBuilderTask(MetadataBuilderTask):
    @property
    def _row_name(self):
        return "posts_loaded"


class RedditorHeatmapBuilderTask(BaseHeatmapBuilderTask[dict[str, Any], RedditorInfo]):
    @property
    def name(self):
        return "Redditor heatmap builder task"


class RedditorTopListingInfoTask(BaseTopListingInfoTask[dict[str, Any], RedditorInfo]):
    @property
    def name(self):
        return "Redditor top listings builder task"


class RedditorTitleWordFrequencyTask(
    BaseWordAnalysisTask[dict[str, Any], RedditorInfo]
):
    @property
    def name(self):
        return "Redditor heatmap builder task"
