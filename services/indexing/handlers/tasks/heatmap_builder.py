import abc
from datetime import datetime
from typing import Callable, TypeVar, TypedDict

from indexing.handlers.operations.heatmap import WeekIntervalHeatmap
from indexing.task import IndexingTask, RunInfoProtocol
from shared.dynamo import DynamoAdapter
from shared.util import get_iso_time_string


class _BestTime(TypedDict):
    day: int  # 0-6
    hour: int
    minute: int


class HeatmapDataRow(TypedDict):
    id: str
    sort_key: str
    heatmap_data: list[int]
    best_times: list[_BestTime]
    last_updated: str
    loading: bool
    index_version: int
    failed: bool


DataEntry = TypeVar("DataEntry")
RunInfo = TypeVar("RunInfo", bound=RunInfoProtocol)
Writer = TypeVar("Writer")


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
            interval_in_minutes=60, date_getter=date_getter
        )
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter):
        pass

    def index(self, item: DataEntry, position: int):
        self._heatmap.add_data_point(item)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            data = []
        else:
            data = self._heatmap.data
        row: HeatmapDataRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "heatmap_data": data,
            "best_times": [],
            "last_updated": get_iso_time_string(),
            "loading": False,
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True
