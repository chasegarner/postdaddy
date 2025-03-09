import abc
from typing import ReadOnly, TypedDict

from indexing.handlers.operations.creator_stats import (
    ConsistentCreatorData,
    CreatorInfoGetter,
    CreatorStatisticsPerSubreddit,
    TopCreatorData,
)
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string


class CreatorStatsForSubredditRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    top_twenty_creators_by_score: ReadOnly[list[TopCreatorData]]
    top_twenty_creators_by_consistency: ReadOnly[list[ConsistentCreatorData]]
    top_fifty_post_titles: ReadOnly[list[str]]
    last_updated: ReadOnly[str]
    failed: ReadOnly[bool]
    index_version: ReadOnly[int]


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
