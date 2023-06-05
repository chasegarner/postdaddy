from typing import Literal, TypedDict

from shared.reddit import ContentPeriod

BEST_TIMES_SORT_KEY = "best-times"
CREATOR_STATS_SORT_KEY = "creator-stats"
AGGREGATE_STATUS_SORT_KEY = "aggregate"
TITLE_ANALYSIS_SORT_KEY = "title-analysis"
TITLE_NGRAMS_SORT_KEY = "ngrams"
TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


class SubredditAggregateStatusRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["aggregate"]
    last_updated: str | None
    last_attempt: str | None
    index_version: int
    quarantined: bool
    banned: bool
    private: bool
    other_error: bool


def make_subreddit_partition_key(subreddit_name: str, period: ContentPeriod):
    return f"sr_{subreddit_name}_{period}"
