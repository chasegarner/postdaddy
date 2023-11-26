from collections.abc import Callable
from datetime import datetime
from typing import Generic, TypeVar

SourceDataType = TypeVar("SourceDataType")


class WeekIntervalHeatmap(Generic[SourceDataType]):

    _MINUTES_IN_A_DAY = 1440

    def __init__(
        self,
        *,
        interval_in_minutes: int,
        date_getter: Callable[[SourceDataType], datetime],
        initial_data: list[int] | None = None,
    ):
        self._heatmap_data: list[int] = [] if initial_data is None else initial_data
        self._interval_in_minutes = interval_in_minutes
        self._date_getter = date_getter

        if not initial_data:
            self._heatmap_data = [
                0 for _ in range(7 * (self._MINUTES_IN_A_DAY // interval_in_minutes))
            ]

    @property
    def data(self):
        return self._heatmap_data

    def add_data_point(self, item: SourceDataType):
        date = self._date_getter(item)
        offset = self._get_offset_from_date(date)
        self._heatmap_data[offset] += 1

    def _get_offset_from_date(self, dt: datetime):
        dt = dt.replace(second=0, microsecond=0)

        day_of_week = dt.weekday()  # Note that 0 is Monday
        offset_within_day = (dt.minute + (dt.hour * 60)) // self._interval_in_minutes

        return (
            day_of_week * (self._MINUTES_IN_A_DAY // self._interval_in_minutes)
        ) + offset_within_day

    def consolidate(self, new_interval: int):
        if new_interval <= self._interval_in_minutes:
            error_message = "Heatmap cannot be consolidated to a lesser interval"
            raise ValueError(error_message)

        x = new_interval // self._interval_in_minutes
        new_map: list[int] = []

        for y in range(len(self._heatmap_data) // x):
            new_map.append(0)
            for i in range(x):
                new_map[y] += self._heatmap_data[i + (y * x)]

        return WeekIntervalHeatmap[SourceDataType](
            initial_data=new_map,
            interval_in_minutes=new_interval,
            date_getter=self._date_getter,
        )
