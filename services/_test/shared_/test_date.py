from shared import date


def test_get_iso_time_string_success():
    pass


def test_compute_local_date_bounds_year():
    start, end = date.compute_local_date_bounds(-7, 2022)
    assert start == "2022-01-01T07:00:00Z"
    assert end == "2023-01-01T06:59:59Z"


def test_compute_local_date_bounds_month():
    start, end = date.compute_local_date_bounds(-7, 2022, 2)
    assert start == "2022-02-01T07:00:00Z"
    assert end == "2022-03-01T06:59:59Z"


def test_compute_local_date_bounds_day():
    start, end = date.compute_local_date_bounds(-7, 2022, 2, 28)
    assert start == "2022-02-28T07:00:00Z"
    assert end == "2022-03-01T06:59:59Z"
