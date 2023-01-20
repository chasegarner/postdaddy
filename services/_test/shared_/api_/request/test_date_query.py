from datetime import datetime, timedelta

import pytest
import pytz

from api.date_query import get_next_date_from_weekday_and_week_offset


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

    match start_date.weekday():
        case 0:
            assert next_day.weekday() == 1
        case 1:
            assert next_day.weekday() == 2
        case 2:
            assert next_day.weekday() == 3
        case 3:
            assert next_day.weekday() == 4
        case 4:
            assert next_day.weekday() == 5
        case 5:
            assert next_day.weekday() == 6
        case 6:
            assert next_day.weekday() == 0
        case _:
            pytest.fail("Invalid day calculation")
