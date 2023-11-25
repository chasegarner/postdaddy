import abc
from typing import TypedDict

from indexing.handlers.operations.creator_stats import (
    ConsistentCreatorData,
    CreatorInfoGetter,
    CreatorStatisticsPerSubreddit,
    TopCreatorData,
)
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.dynamo import DynamoAdapter
from shared.util import get_iso_time_string


class CreatorStatsForSubredditRow(TypedDict):
    id: str
    sort_key: str
    top_twenty_creators_by_score: list[TopCreatorData]
    top_twenty_creators_by_consistency: list[ConsistentCreatorData]
    top_fifty_post_titles: list[str]
    last_updated: str
    failed: bool
    index_version: int


class BaseCreatorStatsTask(
    IndexingTask[DynamoAdapter, DataEntry, RunInfo], metaclass=abc.ABCMeta
):
    def __init__(
        self,
        partition_key: str,
        sort_key: str,
        creator_info_getter: CreatorInfoGetter[DataEntry],
    ):
        self._partition_key = partition_key
        self._sort_key = sort_key
        self._creator_stats = CreatorStatisticsPerSubreddit(creator_info_getter)
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._creator_stats.add_post(item, position + 1)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            creators_by_score = []
            creators_by_consistency = []
        else:
            creators_by_score = self._creator_stats.creators_by_score[:20]
            creators_by_consistency = self._creator_stats.creators_by_frequency[:20]
        row: CreatorStatsForSubredditRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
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
