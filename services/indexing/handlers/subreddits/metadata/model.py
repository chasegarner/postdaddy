from dataclasses import dataclass
from typing import (
    Literal,
    Optional,
    TypeVar,
    TypedDict,
    Union,
)

from indexing.task import RunInfoProtocol
from shared.reddit.flair import UserVisibleLinkFlair

from shared.reddit.validator_model import SubredditMetadata


T = TypeVar("T")

SUBREDDIT_METADATA_SORT_KEY = "metadata"
SUBREDDIT_METADATA_QUEUE_EVENT_TYPE = "subreddit_metadata"


class IndexedSubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: str
    loading: Literal[False]
    index_version: int
    metadata: SubredditMetadata
    flair: list[UserVisibleLinkFlair]


class PendingSubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    loading: Literal[True]
    index_version: int
    metadata: Optional[SubredditMetadata]
    flair: Optional[list[UserVisibleLinkFlair]]


SubredditMetadataRow = Union[IndexedSubredditMetadataRow, PendingSubredditMetadataRow]


@dataclass
class SubredditMetadataInfo(RunInfoProtocol):
    def is_non_indexable(self):
        return False


def make_subreddit_metadata_partition_key(subreddit_name: str):
    return f"sr_{subreddit_name}"
