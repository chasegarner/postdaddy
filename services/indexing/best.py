import datetime
from decimal import Decimal
import heapq
from typing import ReadOnly, TypedDict, TypeVar
import zoneinfo

from shared.error import PreconditionError

T = TypeVar("T")


class _BestTimeWithDay(TypedDict):
    day: ReadOnly[int]
    hour: ReadOnly[int]
    minute: ReadOnly[int]


class _BestTimeSlot(TypedDict):
    slot: ReadOnly[int]
    minute: ReadOnly[int]


def get_ten_best_weekly_times(
    weekly_posts_per_hour_heatmap: list[int],
    best_five_minute_interval_per_hour: list[int],
    timezone: str,
) -> list[_BestTimeWithDay]:
    if not weekly_posts_per_hour_heatmap or not best_five_minute_interval_per_hour:
        return []
    timezone_offset = _get_timezone_offset_in_hours(timezone)
    weekly_posts_per_hour_heatmap = _offset_list(
        weekly_posts_per_hour_heatmap, -timezone_offset
    )
    best_five_minute_interval_per_hour = _offset_list(
        best_five_minute_interval_per_hour, -timezone_offset
    )

    top_ten_slots = _get_indices_of_top_n_values(weekly_posts_per_hour_heatmap, 10)

    best_times: list[_BestTimeWithDay] = [
        {
            "day": slot // 24,
            "minute": best_five_minute_interval_per_hour[slot] * 5,
            "hour": slot % 24,
        }
        for slot in top_ten_slots
    ]

    return best_times


def get_ten_best_time_offsets(
    weekly_posts_per_hour_heatmap: list[int],
    best_five_minute_interval_per_hour: list[int],
):
    top_ten_slots = _get_indices_of_top_n_values(weekly_posts_per_hour_heatmap, 10)

    best_times: list[_BestTimeSlot] = [
        {
            "slot": slot,
            "minute": best_five_minute_interval_per_hour[slot] * 5,
        }
        for slot in top_ten_slots
    ]

    return best_times


def _offset_list(source: list[T], offset: int) -> list[T]:
    return [*source[offset:], *source[0:offset]]


def _get_timezone_offset_in_hours(timezone_name: str):
    try:
        timezone = zoneinfo.ZoneInfo(timezone_name)
    except zoneinfo.ZoneInfoNotFoundError:
        error_message = "Bad timezone detected"
        raise PreconditionError(error_message)
    date_in_timezone = datetime.datetime.now(timezone)

    utc_timedelta = date_in_timezone.utcoffset()

    if not utc_timedelta:
        error_message = "Timezone error"
        raise PreconditionError(error_message)

    return int(utc_timedelta.total_seconds() // 60 // 60)


def _get_indices_of_top_n_values(data: list[int], n: int):
    return heapq.nlargest(n, range(len(data)), data.__getitem__)


class BestTimeCondensed(TypedDict):
    h: ReadOnly[int | Decimal]
    m: ReadOnly[int | Decimal]


def get_n_best_times_for_each_weekday(
    weekly_posts_per_hour_heatmap: list[int],
    best_five_minute_interval_per_hour: list[int],
    n: int,
    timezone: str,
) -> list[list[BestTimeCondensed]]:
    if not weekly_posts_per_hour_heatmap or not best_five_minute_interval_per_hour:
        return []

    timezone_offset = _get_timezone_offset_in_hours(timezone)
    weekly_posts_per_hour_heatmap = _offset_list(
        weekly_posts_per_hour_heatmap, -timezone_offset
    )
    best_five_minute_interval_per_hour = _offset_list(
        best_five_minute_interval_per_hour, -timezone_offset
    )

    total_days = len(weekly_posts_per_hour_heatmap) // 24

    results: list[list[BestTimeCondensed]] = []

    for day_index in range(total_days):
        starting_day_index = day_index * 24

        day_data = weekly_posts_per_hour_heatmap[
            starting_day_index : (starting_day_index + 24)
        ]
        interval_data = best_five_minute_interval_per_hour[
            starting_day_index : (starting_day_index + 24)
        ]

        best_indices = _get_indices_of_top_n_values(day_data, n)
        results.append(
            [{"h": index, "m": interval_data[index] * 5} for index in best_indices]
        )

    return results


def get_best_time_for_each_weekday(
    weekly_posts_per_hour_heatmap: list[int],
    best_five_minute_interval_per_hour: list[int],
    timezone: str,
) -> list[BestTimeCondensed]:
    results = get_n_best_times_for_each_weekday(
        weekly_posts_per_hour_heatmap, best_five_minute_interval_per_hour, 1, timezone
    )

    return [item for sublist in results for item in sublist]
