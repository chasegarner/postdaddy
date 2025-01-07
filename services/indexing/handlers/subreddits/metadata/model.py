from dataclasses import dataclass
from typing import Final, Literal, ReadOnly, TypedDict, TypeVar

from indexing.task import RunInfoProtocol
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator_model import SubredditMetadata

T = TypeVar("T")

SUBREDDIT_METADATA_SORT_KEY: Final = "metadata"
SUBREDDIT_METADATA_QUEUE_EVENT_TYPE: Final = "subreddit_metadata"


class IndexedSubredditMetadataRow(TypedDict):
    id: ReadOnly[str]  # "sr_<subreddit_name>"
    sort_key: ReadOnly[Literal["metadata"]]
    last_updated: ReadOnly[str]
    index_version: ReadOnly[int]
    metadata: ReadOnly[SubredditMetadata]
    flair: ReadOnly[list[UserVisibleLinkFlair]]
    last_attempt: ReadOnly[str | None]


class PendingSubredditMetadataRow(TypedDict):
    id: ReadOnly[str]  # "sr_<subreddit_name>"
    sort_key: ReadOnly[Literal["metadata"]]
    last_updated: ReadOnly[str | None]
    index_version: ReadOnly[int]
    metadata: ReadOnly[SubredditMetadata | None]
    flair: ReadOnly[list[UserVisibleLinkFlair] | None]
    last_attempt: ReadOnly[str | None]


SubredditMetadataRow = IndexedSubredditMetadataRow | PendingSubredditMetadataRow
LATEST_SUBREDDIT_METADATA_ROW_VERSION: Final = 3


@dataclass(frozen=True)
class SubredditMetadataInfo(RunInfoProtocol):
    def is_non_indexable(self):
        return False


def make_subreddit_metadata_partition_key(subreddit_name: str):
    return f"sr_{subreddit_name}"
