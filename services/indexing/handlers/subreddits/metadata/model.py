from dataclasses import dataclass
from typing import (
    Literal,
    Optional,
    TypeVar,
    TypedDict,
)

from indexing.task import RunInfoProtocol
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator_model import SubredditErrorCode, SubredditSpecificRules


T = TypeVar("T")

SUBREDDIT_METADATA_SORT_KEY = "metadata"
SUBREDDIT_RULES_QUEUE_EVENT_TYPE = "subreddit_metadata"


class SubredditAttributes(TypedDict):
    nsfw: bool
    title: str
    description: str
    icon_url: str


class SubredditMetadataRow(TypedDict):
    id: str  # "sr_<subreddit_name>"
    sort_key: Literal["metadata"]
    last_updated: Optional[str]
    loading: bool
    index_version: int
    rules: Optional[SubredditSpecificRules]
    code: Optional[SubredditErrorCode]
    flair: list[UserVisibleLinkFlair]
    attributes: SubredditAttributes


@dataclass
class SubredditRulesInfo(RunInfoProtocol):
    def is_non_indexable(self):
        return False


def make_subreddit_rules_partition_key(subreddit_name: str):
    return f"sr_{subreddit_name}"
