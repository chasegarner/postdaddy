import abc
from collections.abc import Callable
from datetime import datetime
from typing import Final, ReadOnly, TypedDict

from indexing.handlers.operations.heatmap import WeekIntervalHeatmap
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string


class HeatmapDataRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    heatmap_data: ReadOnly[list[int]]
    best_time_per_hour_data: ReadOnly[list[int]]
    last_updated: ReadOnly[str]
    index_version: ReadOnly[int]
    failed: ReadOnly[bool]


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

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._heatmap.add_data_point(item)

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            best_time_per_hour_data = []
            hourly_data = []
        else:
            best_time_per_hour_data = _compute_best_time_per_hour(self._heatmap.data)
            hourly_data = self._heatmap.consolidate(60).data

        last_updated = get_iso_time_string()

        row: HeatmapDataRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "heatmap_data": hourly_data,
            "best_time_per_hour_data": best_time_per_hour_data,
            "last_updated": last_updated,
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True


_TOTAL_5_MINUTE_SEGMENTS_IN_1_HOUR: Final = 12


# Here results are returned in a list of numbers 0 through 19 where 0 = :00 and 11 = :55
def _compute_best_time_per_hour(data: list[int]):
    best_times_per_hour: list[int] = []
    number_of_hours = len(data) // _TOTAL_5_MINUTE_SEGMENTS_IN_1_HOUR
    for x in range(number_of_hours):
        base_index_for_current_hour = x * _TOTAL_5_MINUTE_SEGMENTS_IN_1_HOUR
        max_value = -1
        max_index = -1
        for five_minute_time_slice in range(_TOTAL_5_MINUTE_SEGMENTS_IN_1_HOUR):
            current_five_minute_value = data[
                base_index_for_current_hour + five_minute_time_slice
            ]
            if current_five_minute_value > max_value:
                max_value = current_five_minute_value
                max_index = five_minute_time_slice
        best_times_per_hour.append(max_index)
    return best_times_per_hour
