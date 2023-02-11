from enum import Enum
from typing import Literal, Optional, TypedDict


BEST_TIMES_SORT_KEY = "best-times"
CREATOR_STATS_SORT_KEY = "creator-stats"
AGGREGATE_STATUS_SORT_KEY = "aggregate"
TITLE_ANALYSIS_SORT_KEY = "title-analysis"
TITLE_NGRAMS_SORT_KEY = "ngrams"
TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


class Period(str, Enum):
    YEAR = "year"
    MONTH = "month"
    ALL_TIME = "all"


class SubredditAggregateStatusRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["aggregate"]
    last_updated: Optional[str]
    index_version: int
    loading: bool
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


def make_subreddit_partition_key(subreddit_name: str, period: Period):
    return f"sr_{subreddit_name}_{period}"
