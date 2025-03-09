import abc
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, NotRequired, ReadOnly, TypedDict, cast

from indexing.handlers.operations.top_listings import (
    InfoGetter,
    TitleInfo,
    TopTitleBuilder,
)
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string


class TopListingsIndexRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    last_updated: ReadOnly[str]
    failed: ReadOnly[bool]
    index_version: ReadOnly[int | Decimal]
    row_count: ReadOnly[int | Decimal]
    media_row_count: ReadOnly[int | Decimal]


class TopListingsDataRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    data: ReadOnly[TitleInfo]
    sk2: NotRequired[str]  # Whitelisted


@dataclass  # Whitelisted
class RowCounts:
    total: int
    media: int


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

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._titles.add_listing(item)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            top_titles = []
        else:
            top_titles = self._titles.get_listings()

        row_stats = RowCounts(0, 0)
        all_rows = list(self._generate_rows(top_titles, row_stats))
        row: TopListingsIndexRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
            "row_count": row_stats.total,
            "media_row_count": row_stats.media,
        }
        adapter.write(row)

        adapter.batch_write(cast(list[dict[str, Any]], all_rows))

    def fail(self):
        self._failed = True

    def _generate_rows(self, posts: list[TitleInfo], row_stats: RowCounts):
        current_index = 0
        current_media_index = 0
        for post in posts:
            data: TopListingsDataRow = {
                "id": self._partition_key,
                "sort_key": f"{self._sort_key}_{current_index:04}",
                "data": post,
            }
            current_index += 1
            if post["media"]:
                data["sk2"] = f"{self._sort_key}_m{current_media_index:04}"
                current_media_index += 1
            yield data

        row_stats.total = current_index
        row_stats.media = current_media_index
