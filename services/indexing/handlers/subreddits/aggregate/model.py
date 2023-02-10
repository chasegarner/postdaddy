from enum import Enum
from typing import Literal, Optional, TypedDict


BEST_TIMES_SORT_KEY = "best-times"
CREATOR_STATS_SORT_KEY = "creator-stats"
METADATA_SORT_KEY = "metadata"
TITLE_ANALYSIS_SORT_KEY = "title-analysis"
TITLE_NGRAMS_SORT_KEY = "ngrams"
TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


class Period(str, Enum):
    YEAR = "year"
    MONTH = "month"
    ALL_TIME = "all"


class SubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    loading: bool
    display_name: str
    index_version: int
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


def make_subreddit_partition_key(subreddit_name: str, period: Period):
    return f"sr_{subreddit_name}_{period}"
