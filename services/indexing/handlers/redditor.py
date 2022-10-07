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

from indexing.handlers.common import raw_reddit_date_getter, SubredditInfoGetter
from indexing.handlers.sources import raw_redditor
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


T = TypeVar("T")

_METADATA_SORT_KEY = "metadata"
_POST_TIMES_SORT_KEY = "post-times"
_POST_TITLE_ANALYSIS_SORT_KEY = "post-title-analysis"
_TOP_POSTS_SORT_KEY = "top-posts"
COMMENTS_QUEUE_EVENT_TYPE = "redditor_comments"
POSTS_QUEUE_EVENT_TYPE = "redditor_posts"


logger = logging.getLogger(__name__)


class RedditorMetadataRow(TypedDict):
    id: str  # "redditor_<username>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    comments_loaded: bool
    posts_loaded: bool
    display_name: str
    index_version: int


def _make_redditor_partition_key(username: str):
    return f"subreddit_{username}"


class RedditorHandler:
    def __init__(self, table_adapter: DynamoAdapter, queue_adapter: SqsAdapter):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_all_data(self, username: str):
        (
            metadata_row,
            time_row,
            top_posts_row,
            title_analysis_row,
        ) = self._get_all_data_rows(username.lower())

        if incomplete_status := self._index_if_necessary(username, metadata_row):
            return incomplete_status

        # TODO: Support partial completion...
        index_status = "ready"

        if (
            metadata_row is None
            or time_row is None
            or top_posts_row is None
            or title_analysis_row is None
        ):
            return {"status": "pending"}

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
                "time": time_row["heatmap_data"],
                "words": title_analysis_row["top_words"],
                "top": top_posts_row["top_titles"],
                "total": title_analysis_row["seen"],
                "last_updated": metadata_row["last_updated"],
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
            self._request_indexing(username, first_index=True)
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
            ]
        )

        raw_metadata_row = _find(results, _METADATA_SORT_KEY, RedditorMetadataRow)
        raw_time_row = _find(results, _POST_TIMES_SORT_KEY, HeatmapDataRow)
        top_posts_row = _find(results, _TOP_POSTS_SORT_KEY, TopListingsRow)
        title_analysis_row = _find(
            results, _POST_TITLE_ANALYSIS_SORT_KEY, WordAnalysisRow
        )

        return raw_metadata_row, raw_time_row, top_posts_row, title_analysis_row

    def _request_indexing(self, username: str, *, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": COMMENTS_QUEUE_EVENT_TYPE,
                "name": username,
                "first_index": first_index,
            }
        )
        self._queue_adapter.enqueue(
            {
                "type": POSTS_QUEUE_EVENT_TYPE,
                "name": username,
                "first_index": first_index,
            }
        )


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
        partition_key = _make_redditor_partition_key(self._username)
        self._steps = [
            MetadataBuilderTask(self._username),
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
        return RedditorInfo(False)

    def get_data_source(
        self, run_info: RedditorInfo
    ) -> Optional[Iterator[dict[str, Any]]]:
        return raw_redditor.get_posts(self._username, "top", "year")


class MetadataBuilderTask(IndexingTask[DynamoAdapter, dict[str, Any], RedditorInfo]):
    def __init__(self, username: str):
        self._username = username
        self._failed = False
        self._display_name = username
        self._stats_gathered = False

    @property
    def _partition_key(self):
        return _make_redditor_partition_key(self._username)

    @property
    def name(self):
        return "Metadata Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        if is_first_index:
            metadata_row: RedditorMetadataRow = {
                "id": self._partition_key,
                "sort_key": _METADATA_SORT_KEY,
                "comments_loaded": True,
                "posts_loaded": False,
                "last_updated": None,
                "display_name": self._display_name,
                "index_version": 1,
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

    def write_index(self, adapter: DynamoAdapter, run_info: RedditorInfo):
        metadata_row: RedditorMetadataRow = {
            "id": self._partition_key,
            "sort_key": _METADATA_SORT_KEY,
            "comments_loaded": True,
            "posts_loaded": False,
            "last_updated": get_iso_time_string(),
            "display_name": self._display_name,
            "index_version": 1,
        }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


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
