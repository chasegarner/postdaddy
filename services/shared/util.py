from datetime import datetime, timezone
import os
from typing import Optional


def get_iso_time_string(date: Optional[datetime] = None):
    # TODO: this doesn't account for TZ in the input date.
    if date is None:
        date = datetime.utcnow().replace(tzinfo=timezone.utc)
    return date.strftime("%Y-%m-%dT%H:%M:%SZ")


def require(environment_variable_name: str):
    try:
        return os.environ[environment_variable_name]
    except KeyError:
        raise RuntimeError(
            f'Required environment variable "{environment_variable_name}" is not defined'
        )
