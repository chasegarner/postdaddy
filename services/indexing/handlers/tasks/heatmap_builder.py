import abc
from datetime import datetime
from typing import Callable, TypedDict

from indexing.handlers.operations.heatmap import WeekIntervalHeatmap
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.dynamo import DynamoAdapter
from shared.util import get_iso_time_string


# class _BestTime(TypedDict):
#     day: int  # 0-6
#     hour: int
#     minute: int


class HeatmapDataRow(TypedDict):
    id: str
    sort_key: str
    heatmap_data: list[int]
    last_updated: str
    loading: bool
    index_version: int
    failed: bool


class E5MHeatmapDataRow(TypedDict):
    id: str
    sort_key: str
    heatmap_data: list[int]
    last_updated: str
    loading: bool
    index_version: int
    failed: bool


class BaseHeatmapBuilderTask(
    IndexingTask[DynamoAdapter, DataEntry, RunInfo], metaclass=abc.ABCMeta
):
    def __init__(
        self,
        partition_key: str,
        sort_key: str,
        date_getter: Callable[[DataEntry], datetime],
    ):
        self._partition_key = partition_key
        self._sort_key = sort_key
        self._heatmap = WeekIntervalHeatmap(
            interval_in_minutes=5, date_getter=date_getter
        )
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._heatmap.add_data_point(item)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            e5m_data = []
            hourly_data = []
        else:
            e5m_data = self._heatmap.data
            hourly_data = self._heatmap.consolidate(60).data

        last_updated = get_iso_time_string()

        row: HeatmapDataRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "heatmap_data": hourly_data,
            "last_updated": last_updated,
            "loading": False,
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)
        raw_e5m_row: E5MHeatmapDataRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key + "_e5m",
            "heatmap_data": e5m_data,
            "last_updated": last_updated,
            "loading": False,
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(raw_e5m_row)

    def fail(self):
        self._failed = True
