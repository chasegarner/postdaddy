import abc
from typing import TypedDict

from indexing.handlers.operations.top_listings import (
    InfoGetter,
    TitleInfo,
    TopTitleBuilder,
)
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.dynamo import DynamoAdapter
from shared.util import get_iso_time_string


class TopListingsRow(TypedDict):
    id: str
    sort_key: str
    top_titles: list[TitleInfo]
    last_updated: str
    failed: bool
    index_version: int


class BaseTopListingInfoTask(
    IndexingTask[DynamoAdapter, DataEntry, RunInfo], metaclass=abc.ABCMeta
):
    def __init__(
        self, partition_key: str, sort_key: str, info_getter: InfoGetter[DataEntry]
    ):
        self._partition_key = partition_key
        self._sort_key = sort_key
        self._titles = TopTitleBuilder(info_getter)
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._titles.add_listing(item)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            top_titles = []
        else:
            top_titles = self._titles.get_listings(200)
        row: TopListingsRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "top_titles": top_titles,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True
