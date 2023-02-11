from dataclasses import dataclass
from typing import (
    Literal,
    Optional,
    TypeVar,
    TypedDict,
    Union,
)

from indexing.task import RunInfoProtocol
from shared.reddit.validator_model import SubredditMetadata


T = TypeVar("T")

SUBREDDIT_METADATA_SORT_KEY = "metadata"
SUBREDDIT_RULES_QUEUE_EVENT_TYPE = "subreddit_metadata"


class IndexedSubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: str
    loading: Literal[False]
    index_version: int
    metadata: SubredditMetadata


class PendingSubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    loading: Literal[True]
    index_version: int
    metadata: Optional[SubredditMetadata]


SubredditMetadataRow = Union[IndexedSubredditMetadataRow, PendingSubredditMetadataRow]


@dataclass
class SubredditRulesInfo(RunInfoProtocol):
    def is_non_indexable(self):
        return False


def make_subreddit_rules_partition_key(subreddit_name: str):
    return f"sr_{subreddit_name}"
