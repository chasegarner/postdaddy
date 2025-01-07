from datetime import datetime, timedelta
import re
from typing import Final, Literal, cast, get_args
from zoneinfo import ZoneInfo

from shared.date import now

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

_KNOWN_LITERALS: Final[frozenset[str]] = frozenset(get_args(QueryLiteral))
_IN_N_DAYS_RE: Final = re.compile(r"(?:in_)?([0-9]+)_day(?:s)?")
_EXACT_DATE_RE: Final = re.compile(r"([0-9]{4})(?:-|/)([0-1]?[0-9])(?:-|/)([0-9]{1,2})")
_OFFSET_WEEKDAY_RE: Final = re.compile(
    r"(?:in_)?([0-9]+)_(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:s)?"
)
_WEEKDAY_NAME_TO_INT: Final = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}


def resolve_date_from_query(query: str, today: datetime | None = None):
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
    match query:
        case "today":
            date = get_n_days_from_today(today, 0)
        case "tomorrow":
            date = get_n_days_from_today(today, 1)
        case "monday":
            date = get_next_date_from_weekday_and_week_offset(today, 0, 0)
        case "next_monday":
            date = get_next_date_from_weekday_and_week_offset(today, 0, 1)
        case "tuesday":
            date = get_next_date_from_weekday_and_week_offset(today, 1, 0)
        case "next_tuesday":
            date = get_next_date_from_weekday_and_week_offset(today, 1, 1)
        case "wednesday":
            date = get_next_date_from_weekday_and_week_offset(today, 2, 0)
        case "next_wednesday":
            date = get_next_date_from_weekday_and_week_offset(today, 2, 1)
        case "thursday":
            date = get_next_date_from_weekday_and_week_offset(today, 3, 0)
        case "next_thursday":
            date = get_next_date_from_weekday_and_week_offset(today, 3, 1)
        case "friday":
            date = get_next_date_from_weekday_and_week_offset(today, 4, 0)
        case "next_friday":
            date = get_next_date_from_weekday_and_week_offset(today, 4, 1)
        case "saturday":
            date = get_next_date_from_weekday_and_week_offset(today, 5, 0)
        case "next_saturday":
            date = get_next_date_from_weekday_and_week_offset(today, 5, 1)
        case "sunday":
            date = get_next_date_from_weekday_and_week_offset(today, 6, 0)
        case "next_sunday":
            date = get_next_date_from_weekday_and_week_offset(today, 6, 1)

    return date


def get_next_date_from_weekday_and_week_offset(
    today: datetime, target_day_number: int, week_offset: int
):
    if target_day_number > 6 or target_day_number < 0:
        error_message = "Invalid weekday number"
        raise ValueError(error_message)
    if week_offset < 0:
        error_message = "Invalid week offset"
        raise ValueError(error_message)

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
        return datetime(year, month, day, tzinfo=ZoneInfo(timezone))
    except ValueError:
        return None


# TODO: Best Time Ranges

# best_within_4_days
# best_next_4_days (compatibility with PP/SR)

# best_this_week
# best_next_week
# best_in_2_weeks
