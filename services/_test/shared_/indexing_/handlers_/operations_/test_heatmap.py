from datetime import datetime

from hypothesis import given, strategies

from indexing.handlers.operations.heatmap import WeekIntervalHeatmap


def _get_date(point: datetime):
    return point


@given(strategies.lists(strategies.datetimes(), min_size=100))
def test_heatmap_consolidation(datetimes: list[datetime]):
    hourly_heatmap = WeekIntervalHeatmap(interval_in_minutes=60, date_getter=_get_date)

    for dt in datetimes:
        hourly_heatmap.add_data_point(dt)

    every_five_minutes_heatmap = WeekIntervalHeatmap(
        interval_in_minutes=5, date_getter=_get_date
    )

    for dt in datetimes:
        every_five_minutes_heatmap.add_data_point(dt)

    assert hourly_heatmap.data == every_five_minutes_heatmap.consolidate(60).data
