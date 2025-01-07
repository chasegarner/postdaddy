from enum import StrEnum
import re
from typing import Final

_author: Final = "FredrickBear"
_version: Final = "0.2.0"

MAIN_APP_USER_AGENT: Final = f"web:postdaddy:v{_version} (by /u/{_author})"
SUBREDDIT_NAME_REGEX: Final = re.compile(r"\A(?!_)[A-Za-z0-9_]{3,21}\Z")


class ContentPeriod(StrEnum):
    YEAR = "year"
    MONTH = "month"
    ALL_TIME = "all"
