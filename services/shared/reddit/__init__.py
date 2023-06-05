from enum import Enum
import functools
import re
from typing import Callable, ParamSpec, TypeVar

_author = "FredrickBear"
_version = "0.2.0"

MAIN_APP_USER_AGENT = f"web:postdaddy:v{_version} (by /u/{_author})"
INDEXER_APP_USER_AGENT = f"web:postdaddy-insights:v{_version} (by /u/{_author})"

_REDDIT_API_URL_BASE = "https://oauth.reddit.com"

SUBREDDIT_NAME_REGEX = re.compile(r"\A(?!_)[A-Za-z0-9_]{3,21}\Z")


class ContentPeriod(str, Enum):
    YEAR = "year"
    MONTH = "month"
    ALL_TIME = "all_time"


def make_reddit_api_url(path: str):
    if path.startswith("/"):
        path = path[1:]
    return f"{_REDDIT_API_URL_BASE}/{path}"


_P = ParamSpec("_P")
_T = TypeVar("_T")


def reddit_request(_endpoint: str):
    def inner(func: Callable[_P, _T]) -> Callable[_P, _T]:
        @functools.wraps(func)
        def wrapper(
            *args: _P.args,
            **kwargs: _P.kwargs,
        ):
            return func(*args, **kwargs)

        return wrapper

    return inner
