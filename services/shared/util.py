from datetime import datetime, timezone
import os


def get_iso_time_string():
    return datetime.utcnow().replace(tzinfo=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def require(environment_variable_name: str):
    try:
        return os.environ[environment_variable_name]
    except KeyError:
        raise RuntimeError(
            f'Required environment variable "{environment_variable_name}" is not defined'
        )
