# ruff: noqa: PLR2004

from datetime import datetime, timedelta

import pytest
import pytz

from api.date_query import (
    get_next_date_from_weekday_and_week_offset,
    resolve_date_from_query,
)

_UTC = pytz.timezone("UTC")


@pytest.mark.parametrize(
    ("query", "expected_datetime"),
    [
        ("today", datetime(2023, 1, 20, tzinfo=_UTC)),
        ("tomorrow", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("monday", datetime(2023, 1, 23, tzinfo=_UTC)),
        ("next_monday", datetime(2023, 1, 30, tzinfo=_UTC)),
        ("tuesday", datetime(2023, 1, 24, tzinfo=_UTC)),
        ("next_tuesday", datetime(2023, 1, 31, tzinfo=_UTC)),
        ("wednesday", datetime(2023, 1, 25, tzinfo=_UTC)),
        ("next_wednesday", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("thursday", datetime(2023, 1, 26, tzinfo=_UTC)),
        ("next_thursday", datetime(2023, 2, 2, tzinfo=_UTC)),
        ("friday", datetime(2023, 1, 20, tzinfo=_UTC)),
        ("next_friday", datetime(2023, 1, 27, tzinfo=_UTC)),
        ("saturday", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("next_saturday", datetime(2023, 1, 28, tzinfo=_UTC)),
        ("sunday", datetime(2023, 1, 22, tzinfo=_UTC)),
        ("next_sunday", datetime(2023, 1, 29, tzinfo=_UTC)),
        ("2023-02-01", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("2023-2-1", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("2023/02/01", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("2023/2/1", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("0_days", datetime(2023, 1, 20, tzinfo=_UTC)),
        ("in_0_days", datetime(2023, 1, 20, tzinfo=_UTC)),
        ("1_days", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("in_1_days", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("1_day", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("in_1_day", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("90_days", datetime(2023, 4, 20, tzinfo=_UTC)),
        ("in_90_days", datetime(2023, 4, 20, tzinfo=_UTC)),
        ("90_day", datetime(2023, 4, 20, tzinfo=_UTC)),
        ("in_90_day", datetime(2023, 4, 20, tzinfo=_UTC)),
        ("0_mondays", datetime(2023, 1, 23, tzinfo=_UTC)),
        ("1_mondays", datetime(2023, 1, 30, tzinfo=_UTC)),
        ("2_mondays", datetime(2023, 2, 6, tzinfo=_UTC)),
        ("in_0_mondays", datetime(2023, 1, 23, tzinfo=_UTC)),
        ("in_1_mondays", datetime(2023, 1, 30, tzinfo=_UTC)),
        ("in_2_mondays", datetime(2023, 2, 6, tzinfo=_UTC)),
        ("in_0_tuesdays", datetime(2023, 1, 24, tzinfo=_UTC)),
        ("in_1_tuesdays", datetime(2023, 1, 31, tzinfo=_UTC)),
        ("in_2_tuesdays", datetime(2023, 2, 7, tzinfo=_UTC)),
        ("in_0_wednesdays", datetime(2023, 1, 25, tzinfo=_UTC)),
        ("in_1_wednesdays", datetime(2023, 2, 1, tzinfo=_UTC)),
        ("in_2_wednesdays", datetime(2023, 2, 8, tzinfo=_UTC)),
        ("in_0_thursdays", datetime(2023, 1, 26, tzinfo=_UTC)),
        ("in_1_thursdays", datetime(2023, 2, 2, tzinfo=_UTC)),
        ("in_2_thursdays", datetime(2023, 2, 9, tzinfo=_UTC)),
        ("in_0_fridays", datetime(2023, 1, 20, tzinfo=_UTC)),
        ("in_1_fridays", datetime(2023, 1, 27, tzinfo=_UTC)),
        ("in_2_fridays", datetime(2023, 2, 3, tzinfo=_UTC)),
        ("in_0_saturdays", datetime(2023, 1, 21, tzinfo=_UTC)),
        ("in_1_saturdays", datetime(2023, 1, 28, tzinfo=_UTC)),
        ("in_2_saturdays", datetime(2023, 2, 4, tzinfo=_UTC)),
        ("in_0_sundays", datetime(2023, 1, 22, tzinfo=_UTC)),
        ("in_1_sundays", datetime(2023, 1, 29, tzinfo=_UTC)),
        ("in_2_sundays", datetime(2023, 2, 5, tzinfo=_UTC)),
        ("in_0_sunday", datetime(2023, 1, 22, tzinfo=_UTC)),
        ("in_1_sunday", datetime(2023, 1, 29, tzinfo=_UTC)),
        ("in_2_sunday", datetime(2023, 2, 5, tzinfo=_UTC)),
    ],
)
def test_resolve_date_from_query(query: str, expected_datetime: datetime):
    today = datetime(2023, 1, 20, tzinfo=_UTC)

    assert resolve_date_from_query(query, today) == expected_datetime


@pytest.mark.parametrize(
    "query",
    [
        "unrecognized",
        "next_unrecognized",
        "-1_days",
        "-1_day",
        "in_-1_day",
        "in_-1_days",
        "-1_monday",
        "-1_mondays",
        "in_-1_monday",
        "in_-1_mondays",
        "",
    ],
)
def test_expected_errors(query: str):
    today = datetime(2023, 1, 20, tzinfo=_UTC)

    assert resolve_date_from_query(query, today) is None


@pytest.mark.parametrize("week_offset", range(4))
@pytest.mark.parametrize("weekday_offset", range(7))
def test_get_next_date(weekday_offset: int, week_offset: int):
    start_date = datetime(
        2023, 1, 16 + weekday_offset, 0, 0, 0, 0, pytz.timezone("America/Phoenix")
    )

    same_day = get_next_date_from_weekday_and_week_offset(
        start_date, weekday_offset % 7, 0
    )
    assert start_date == same_day

    same_day_with_week_offset = get_next_date_from_weekday_and_week_offset(
        start_date, weekday_offset % 7, week_offset
    )
    assert same_day_with_week_offset == start_date + timedelta(weeks=week_offset)

    next_day = get_next_date_from_weekday_and_week_offset(
        start_date, (weekday_offset + 1) % 7, 0
    )

    if start_date.weekday() == 0:
        assert next_day.weekday() == 1
    elif start_date.weekday() == 1:
        assert next_day.weekday() == 2
    elif start_date.weekday() == 2:
        assert next_day.weekday() == 3
    elif start_date.weekday() == 3:
        assert next_day.weekday() == 4
    elif start_date.weekday() == 4:
        assert next_day.weekday() == 5
    elif start_date.weekday() == 5:
        assert next_day.weekday() == 6
    elif start_date.weekday() == 6:
        assert next_day.weekday() == 0
    else:
        pytest.fail("Invalid day calculation")
