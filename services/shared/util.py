from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, tzinfo
import decimal
from hashlib import md5
import os
from typing import Any, TypeVar, cast
import uuid
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
import pytz
import shortuuid

from shared.types import ApplicationStageName, EffectiveApplicationStageName


def now(*, zone_aware: bool = True):
    if zone_aware:
        return datetime.utcnow().replace(tzinfo=UTC)
    return datetime.utcnow()


def tz_now(zone: str):
    return datetime.utcnow().replace(tzinfo=pytz.timezone(zone))


def get_iso_time_string(date: datetime | None = None):
    if date is None:
        date = now()
    else:
        date = date.astimezone(UTC)
    return date.strftime("%Y-%m-%dT%H:%M:%SZ")


def get_iso_time_string_with_offset(offset: timedelta, *, date: datetime | None = None):
    if date is None:
        date = now()
    else:
        date = date.astimezone(UTC)

    offset_date = date + offset

    return get_iso_time_string(offset_date)


def get_iso_time_string_from_epoch(epoch: float | decimal.Decimal):
    return get_iso_time_string(get_datetime_from_epoch(epoch))


def get_datetime_from_epoch(epoch: float | decimal.Decimal):
    return datetime.fromtimestamp(int(epoch))


def get_datetime_from_iso_string(iso_string: str):
    return datetime.fromisoformat(iso_string)


def compute_local_date_bounds(
    utc_offset: int, year: int, month: int | None = None, day: int | None = None
):
    if utc_offset < -12 or utc_offset > 14:
        raise ValueError("Invalid UTC offset specified")
    if month is not None and (month < 1 or month > 12):
        raise ValueError("Invalid month")
    if day is not None and (day < 1 or day > 31):
        raise ValueError("Invalid day")

    base_date = get_datetime_from_iso_string(
        f"{f'{year:04d}'}-{f'{month:02d}' if month else '01'}-{f'{day:02d}' if day else '01'}T00:00:00Z"
    )

    offsetted_start_date = base_date + timedelta(hours=-utc_offset)

    if not month and not day:
        offsetted_end_date = offsetted_start_date + relativedelta(years=1)
    elif not day:
        offsetted_end_date = offsetted_start_date + relativedelta(months=1)
    else:
        offsetted_end_date = offsetted_start_date + timedelta(days=1)

    offsetted_end_date = offsetted_end_date + timedelta(milliseconds=-1)

    return get_iso_time_string(offsetted_start_date), get_iso_time_string(
        offsetted_end_date
    )


def require(environment_variable_name: str):
    try:
        return os.environ[environment_variable_name]
    except KeyError:
        raise RuntimeError(
            f'Required environment variable "{environment_variable_name}" is not defined'
        )


def get_application_stage_name():
    return cast(ApplicationStageName, require("STAGE"))


def get_effective_application_stage_name():
    return cast(EffectiveApplicationStageName, require("EFFECTIVE_STAGE"))


def is_none_or_empty_string(value: Any):
    return value is None or value == ""


def was_at_least_x_minutes_ago(date: datetime, minutes: int):
    return (now() - date).total_seconds() >= (60 * minutes)


def was_at_least_x_minutes_ago_iso(iso_string: str, minutes: int):
    date = get_datetime_from_iso_string(iso_string)
    return was_at_least_x_minutes_ago(date, minutes)


def is_in_future_with_minute_offset(date: datetime, offset: int = 0):
    zone_aware = date.tzinfo is not None
    current_date = now(zone_aware=zone_aware).replace(second=0, microsecond=0)
    return date > current_date + timedelta(minutes=offset)


def is_in_future_with_minute_offset_iso(date: str, offset: int = 0):
    return is_in_future_with_minute_offset(get_datetime_from_iso_string(date), offset)


def is_in_future_with_minute_offset_iso_as_local(date: str, zone: str, offset: int = 0):
    dt = get_datetime_from_iso_string(date)
    dt2 = dt.replace(tzinfo=ZoneInfo(zone))
    return is_in_future_with_minute_offset(dt2, offset)


def round_to_next_x_minute_interval(dt: datetime, interval_in_minutes: int = 5):
    time = dt + timedelta(minutes=interval_in_minutes)
    time = time - timedelta(minutes=time.minute % interval_in_minutes)
    time = time.replace(second=0, microsecond=0)
    return time


def compute_rounded_date_with_offset(
    date: datetime, offset_in_seconds: int, interval_in_minutes: int = 5
):
    time = round_to_next_x_minute_interval(date, interval_in_minutes)
    time += timedelta(seconds=offset_in_seconds)
    return get_iso_time_string(time)


def compute_rounded_date_with_offset_iso(
    date: str, offset_in_seconds: int, interval_in_minutes: int = 5
):
    return compute_rounded_date_with_offset(
        get_datetime_from_iso_string(date), offset_in_seconds, interval_in_minutes
    )


# AWS types wrapped by boto (eg: responses from DynamoDB query) use Decimal rather than int,
# so this handler ensures that JSON created from these objects is serialized correctly
def default_type_error_handler(obj: Any):
    if isinstance(obj, decimal.Decimal):
        return int(obj)
    raise TypeError


def get_gravitar(email_address: str):
    gravitar_hash = md5(email_address.lower().encode("utf-8")).hexdigest()  # noqa: S324
    return f"https://www.gravatar.com/avatar/{gravitar_hash}?d=404&s=200"


def get_epoch_with_offset(delta: timedelta, *, reference_date: datetime | None = None):
    if not reference_date:
        reference_date = now()
    return int((reference_date + delta).timestamp())


def convert_simple_date_to_datetime(date_string: str, zone: tzinfo | None = None):
    year, month, day = date_string.split("-")
    return datetime(int(year), int(month), int(day), tzinfo=zone)


def make_short_uuid() -> str:
    long_uuid = uuid.uuid4()
    return shortuuid.encode(long_uuid)


def make_gramatical_list(
    items: list[str], conjunction: str = "and", *, quote_items: bool = True
):
    if len(items) == 0:
        return ""

    if len(items) == 1:
        return f'"{items[0]}"' if quote_items else items[0]

    result = ""
    quote_mark = '"'

    for index, item in enumerate(items):
        if index == len(items) - 1:
            result += f'{conjunction} {quote_mark if quote_items else ""}{item}{quote_mark if quote_items else ""}'
        else:
            result += f'{quote_mark if quote_items else ""}{item}{quote_mark if quote_items else ""}'

    return result


def convert_friendly_interval_to_hours(interval_str: str):
    cleaned_interval = interval_str.replace(" ", "").strip().lower()

    if cleaned_interval[-1].isdigit():
        return int(cleaned_interval)

    number = int(cleaned_interval[:-1])

    if cleaned_interval.endswith("h"):
        return number
    elif cleaned_interval.endswith("d"):
        return 24 * number

    raise ValueError


T = TypeVar("T", covariant=False)


def chain_functions(functions: list[Callable[[T], T]]) -> Callable[[T], T]:
    def chained_function(data: T):
        for f in functions:
            data = f(data)
        return data

    return chained_function


@dataclass(frozen=True)
class DateRange:
    start_date: datetime
    end_date: datetime

    def get_days_in_range(self) -> list[datetime]:
        if self.start_date > self.end_date:
            raise ValueError("Start date is greater than end date")

        dates: list[datetime] = []

        running_date = self.start_date

        while running_date <= self.end_date:
            dates.append(running_date)
            running_date = running_date + timedelta(days=1)

        return dates

    def get_iso_dates_exclusive(self):
        return get_iso_time_string(self.start_date), get_iso_time_string(
            self.end_date + timedelta(days=1, microseconds=-1)
        )

    @classmethod
    def from_iso_strings(cls, start_date: str, end_date: str):
        return cls(
            get_datetime_from_iso_string(start_date),
            get_datetime_from_iso_string(end_date),
        )
