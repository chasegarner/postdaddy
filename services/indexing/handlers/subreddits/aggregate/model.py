from typing import Literal, ReadOnly, TypedDict

from shared.reddit import ContentPeriod

BEST_TIMES_SORT_KEY = "best-times"
CREATOR_STATS_SORT_KEY = "creator-stats"
AGGREGATE_STATUS_SORT_KEY = "aggregate"
TITLE_ANALYSIS_SORT_KEY = "title-analysis"
TITLE_NGRAMS_SORT_KEY = "ngrams"
TOP_LISTINGS_SORT_KEY = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE = "subreddit"


class SubredditAggregateStatusRow(TypedDict):
    id: ReadOnly[str]  # "sr_<subreddit_name>"
    sort_key: ReadOnly[Literal["aggregate"]]
    last_updated: ReadOnly[str | None]
    last_attempt: ReadOnly[str | None]
    index_version: ReadOnly[int]
    quarantined: ReadOnly[bool]
    banned: ReadOnly[bool]
    private: ReadOnly[bool]
    other_error: ReadOnly[bool]


def make_subreddit_partition_key(subreddit_name: str, period: ContentPeriod):
    return f"sr_{subreddit_name}_{period}"
