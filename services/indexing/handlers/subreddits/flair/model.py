from dataclasses import dataclass
from typing import (
    Literal,
    Optional,
    TypedDict,
    Union,
)

from indexing.task import RunInfoProtocol
from shared.reddit.flair import UserVisibleLinkFlair


SUBREDDIT_FLAIR_SORT_KEY = "flair"
SUBREDDIT_FLAIR_QUEUE_EVENT_TYPE = "subreddit_flair"


class IndexedSubredditFlairRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["flair"]
    last_updated: str
    loading: Literal[False]
    index_version: int
    flair: list[UserVisibleLinkFlair]


class PendingSubredditFlairRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["flair"]
    last_updated: Optional[str]
    loading: Literal[True]
    index_version: int
    flair: Optional[list[UserVisibleLinkFlair]]


SubredditFlairRow = Union[IndexedSubredditFlairRow, PendingSubredditFlairRow]


@dataclass
class SubredditFlairInfo(RunInfoProtocol):
    def is_non_indexable(self):
        return False


def make_subreddit_rules_partition_key(subreddit_name: str):
    return f"sr_{subreddit_name}"
