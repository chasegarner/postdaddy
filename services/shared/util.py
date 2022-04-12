from datetime import datetime, timezone
import os
from typing import Optional, Union


def now():
    return datetime.utcnow().replace(tzinfo=timezone.utc)


def get_iso_time_string(date: Optional[datetime] = None):
    # TODO: this doesn't account for TZ in the input date.
    if date is None:
        date = now()
    return date.strftime("%Y-%m-%dT%H:%M:%SZ")


def get_iso_time_string_from_epoch(epoch: Union[int, float]):
    return get_iso_time_string(datetime.fromtimestamp(int(epoch)))


def get_datetime_from_iso_string(iso_string: str):
    return datetime.strptime(iso_string, "%Y-%m-%dT%H:%M:%S%z")


def require(environment_variable_name: str):
    try:
        return os.environ[environment_variable_name]
    except KeyError:
        raise RuntimeError(
            f'Required environment variable "{environment_variable_name}" is not defined'
        )
