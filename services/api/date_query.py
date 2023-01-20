from datetime import datetime, timedelta
import re
from typing import Literal, Optional, cast, get_args

import pytz

from shared.util import now


QueryLiteral = Literal[
    "today",
    "tomorrow",
    "monday",
    "next_monday",
    "tuesday",
    "next_tuesday",
    "wednesday",
    "next_wednesday",
    "thursday",
    "next_thursday",
    "friday",
    "next_friday",
    "saturday",
    "next_saturday",
    "sunday",
    "next_sunday",
]

_KNOWN_LITERALS: frozenset[str] = frozenset(get_args(QueryLiteral))
_IN_N_DAYS_RE = re.compile(r"(?:in_)?([0-9]+)_day(?:s)?")
_EXACT_DATE_RE = re.compile(r"([0-9]{4})(?:-|/)([0-1]?[0-9])(?:-|/)([0-9]{1,2})")
_OFFSET_WEEKDAY_RE = re.compile(
    r"(?:in_)?([0-9]+)_(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:s)?"
)
_WEEKDAY_NAME_TO_INT = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}


def resolve_date_from_query(query: str, today: Optional[datetime] = None):
    if not today:
        today = now()

    if query in _KNOWN_LITERALS:
        return _resolve_literal_query(today, cast(QueryLiteral, query))
    elif match := _EXACT_DATE_RE.match(query):
        year, month, day = match.groups()
        return get_exact_date(int(year), int(month), int(day), "UTC")
    elif match := _IN_N_DAYS_RE.match(query):
        day_count = int(match.groups()[0])
        return get_n_days_from_today(today, day_count)
    elif match := _OFFSET_WEEKDAY_RE.match(query):
        groups = match.groups()
        offset = int(groups[0])
        try:
            weekday = _WEEKDAY_NAME_TO_INT[groups[1]]
        except KeyError:
            return None
        return get_next_date_from_weekday_and_week_offset(today, weekday, offset)

    return None


def _resolve_literal_query(today: datetime, query: QueryLiteral):
    if query == "today":
        return get_n_days_from_today(today, 0)
    elif query == "tomorrow":
        return get_n_days_from_today(today, 1)
    elif query == "monday":
        return get_next_date_from_weekday_and_week_offset(today, 0, 0)
    elif query == "next_monday":
        return get_next_date_from_weekday_and_week_offset(today, 0, 1)
    elif query == "tuesday":
        return get_next_date_from_weekday_and_week_offset(today, 1, 0)
    elif query == "next_tuesday":
        return get_next_date_from_weekday_and_week_offset(today, 1, 1)
    elif query == "wednesday":
        return get_next_date_from_weekday_and_week_offset(today, 2, 0)
    elif query == "next_wednesday":
        return get_next_date_from_weekday_and_week_offset(today, 2, 1)
    elif query == "thursday":
        return get_next_date_from_weekday_and_week_offset(today, 3, 0)
    elif query == "next_thursday":
        return get_next_date_from_weekday_and_week_offset(today, 3, 1)
    elif query == "friday":
        return get_next_date_from_weekday_and_week_offset(today, 4, 0)
    elif query == "next_friday":
        return get_next_date_from_weekday_and_week_offset(today, 4, 1)
    elif query == "saturday":
        return get_next_date_from_weekday_and_week_offset(today, 5, 0)
    elif query == "next_saturday":
        return get_next_date_from_weekday_and_week_offset(today, 5, 1)
    elif query == "sunday":
        return get_next_date_from_weekday_and_week_offset(today, 6, 0)
    elif query == "next_sunday":
        return get_next_date_from_weekday_and_week_offset(today, 6, 1)


def get_next_date_from_weekday_and_week_offset(
    today: datetime, target_day_number: int, week_offset: int
):
    if target_day_number > 6 or target_day_number < 0:
        raise ValueError("Invalid weekday number")
    if week_offset < 0:
        raise ValueError("Invalid week offset")

    day_offset = (target_day_number - today.weekday() + 7) % 7

    return today.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(
        weeks=week_offset, days=day_offset
    )


def get_n_days_from_today(today: datetime, n: int):
    return (today + timedelta(days=n)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )


def get_exact_date(year: int, month: int, day: int, timezone: str):
    try:
        return datetime(year, month, day, tzinfo=pytz.timezone(timezone))
    except ValueError:
        return None


# TODO: Best Time Ranges

# best_within_4_days
# best_next_4_days (compatibility with PP/SR)

# best_this_week
# best_next_week
# best_in_2_weeks
