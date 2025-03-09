from collections.abc import Generator, Iterator
from dataclasses import KW_ONLY, dataclass
from typing import Any

from indexing.handlers.common import SubredditInfoGetter, raw_reddit_date_getter
from indexing.handlers.operations.creator_stats import CreatorInfoGetter
from indexing.handlers.sources import raw_subreddit
from indexing.handlers.subreddits.aggregate.model import (
    AGGREGATE_STATUS_SORT_KEY,
    BEST_TIMES_SORT_KEY,
    CREATOR_STATS_SORT_KEY,
    TITLE_ANALYSIS_SORT_KEY,
    TITLE_NGRAMS_SORT_KEY,
    TOP_LISTINGS_SORT_KEY,
    SubredditAggregateStatusRow,
    make_subreddit_partition_key,
)
from indexing.handlers.tasks.creator_stats import BaseCreatorStatsTask
from indexing.handlers.tasks.heatmap_builder import BaseHeatmapBuilderTask
from indexing.handlers.tasks.ngram_builder import BaseNGramTask
from indexing.handlers.tasks.top_listings import BaseTopListingInfoTask
from indexing.handlers.tasks.word_analysis import BaseWordAnalysisTask
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string
from shared.reddit import ContentPeriod, error
from shared.reddit.client import RedditClient


@dataclass  # Whitelisted
class SubredditInfo(RunInfoProtocol):
    _: KW_ONLY
    banned: bool
    private: bool
    quarantined: bool
    other_error: bool

    def is_non_indexable(self):
        return self.banned or self.private or self.quarantined or self.other_error


class MetadataBuilderTask(IndexingTask[DynamoAdapter, dict[str, Any], SubredditInfo]):
    def __init__(self, subreddit_name: str, period: ContentPeriod):
        self._subreddit_name = subreddit_name
        self._period = period
        self._failed = False
        self._display_name = subreddit_name
        self._stats_gathered = False

    @property
    def _partition_key(self):
        return make_subreddit_partition_key(self._subreddit_name, self._period)

    @property
    def name(self):
        return "Metadata Task"

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        if is_first_index:
            metadata_row: SubredditAggregateStatusRow = {
                "id": self._partition_key,
                "sort_key": AGGREGATE_STATUS_SORT_KEY,
                "last_updated": None,
                "index_version": 1,
                "quarantined": False,
                "banned": False,
                "private": False,
                "other_error": False,
                "last_attempt": get_iso_time_string(),
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": AGGREGATE_STATUS_SORT_KEY},
                values_to_update={"last_attempt": get_iso_time_string()},
            )

    def index(self, item: dict[str, Any], position: int):
        if not self._stats_gathered:
            self._display_name = item["subreddit"]
            self._stats_gathered = True

    def write_index(self, adapter: DynamoAdapter, run_info: SubredditInfo):
        metadata_row: SubredditAggregateStatusRow = {
            "id": self._partition_key,
            "sort_key": AGGREGATE_STATUS_SORT_KEY,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "quarantined": run_info.quarantined,
            "banned": run_info.banned,
            "private": run_info.private,
            "other_error": run_info.other_error,
            "last_attempt": None,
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
    def __init__(
        self,
        subreddit: str,
        period: ContentPeriod,
        table_adapter: DynamoAdapter,
        reddit_client: RedditClient,
        access_token: str,
    ):
        self._subreddit = subreddit.lower()
        self._period = period
        self._writer = table_adapter
        self._steps = [
            MetadataBuilderTask(self._subreddit, self._period),
            SubredditHeatmapBuilderTask(
                make_subreddit_partition_key(self._subreddit, self._period),
                BEST_TIMES_SORT_KEY,
                raw_reddit_date_getter,
            ),
            CreatorStatsPerSubredditTask(
                make_subreddit_partition_key(self._subreddit, self._period),
                CREATOR_STATS_SORT_KEY,
                SubredditCreatorInfoGetter(),
            ),
            SubredditTopListingInfoTask(
                make_subreddit_partition_key(self._subreddit, self._period),
                TOP_LISTINGS_SORT_KEY,
                SubredditInfoGetter(),
            ),
            SubredditTitleWordFrequencyTask(
                make_subreddit_partition_key(self._subreddit, self._period),
                TITLE_ANALYSIS_SORT_KEY,
                lambda x: x["title"],
            ),
            SubredditTitleNGramTask(
                make_subreddit_partition_key(self._subreddit, self._period),
                TITLE_NGRAMS_SORT_KEY,
                lambda x: x["title"],
            ),
        ]
        self._reddit_client = reddit_client
        self._access_token = access_token

    def get_initial_run_info(self):
        return SubredditInfo(
            banned=False, private=False, quarantined=False, other_error=False
        )

    def get_data_source(
        self, run_info: SubredditInfo
    ) -> Iterator[dict[str, Any]] | None:
        return _get_listings_wrapped(
            self._reddit_client,
            self._access_token,
            run_info,
            self._subreddit,
            "top",
            str(self._period),
        )


def _get_listings_wrapped(
    reddit_client: RedditClient,
    access_token: str,
    run_info: SubredditInfo,
    subreddit: str,
    category: str,
    timeframe: str,
) -> Generator[Any, Any]:
    try:
        yield from raw_subreddit.get_listings(
            reddit_client, access_token, subreddit, category, timeframe
        )
    except error.SubredditBanned:
        run_info.banned = True
    except error.SubredditPrivate:
        run_info.private = True
    except error.SubredditQuarantined:
        run_info.quarantined = True
    except error.SubredditError:
        run_info.other_error = True


class SubredditCreatorInfoGetter(CreatorInfoGetter[dict[str, Any]]):
    def get_author(self, item: dict[str, Any]):
        return item["author"]

    def get_score(self, item: dict[str, Any]):
        return item["score"]

    def get_flair_text(self, item: dict[str, Any]):
        return item.get("author_flair_text")

    def get_nsfw(self, item: dict[str, Any]):
        return item["over_18"]
