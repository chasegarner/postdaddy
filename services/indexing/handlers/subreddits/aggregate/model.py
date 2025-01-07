from typing import Final, Literal, ReadOnly, TypedDict

from shared.reddit import ContentPeriod

BEST_TIMES_SORT_KEY: Final = "best-times"
CREATOR_STATS_SORT_KEY: Final = "creator-stats"
AGGREGATE_STATUS_SORT_KEY: Final = "aggregate"
TITLE_ANALYSIS_SORT_KEY: Final = "title-analysis"
TITLE_NGRAMS_SORT_KEY: Final = "ngrams"
TOP_LISTINGS_SORT_KEY: Final = "top-listings"
SUBREDDIT_QUEUE_EVENT_TYPE: Final = "subreddit"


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
