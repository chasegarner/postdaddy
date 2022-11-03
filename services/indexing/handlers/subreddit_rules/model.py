from dataclasses import dataclass
from typing import (
    Literal,
    Optional,
    TypeVar,
    TypedDict,
)

from indexing.task import RunInfoProtocol
from shared.reddit.validator_model import SubredditErrorCode, SubredditSpecificRules


T = TypeVar("T")

SUBREDDIT_RULES_SORT_KEY = "post-rules"
SUBREDDIT_RULES_QUEUE_EVENT_TYPE = "post-rules"


class IndexBotSecret(TypedDict):
    refresh_token: str
    client_secret: str
    client_id: str


class SubredditRulesDataRow(TypedDict):
    id: str  # "post-rules_<subreddit_name>"
    sort_key: Literal["post-rules"]
    last_updated: Optional[str]
    loading: bool
    index_version: int
    rules: Optional[SubredditSpecificRules]
    code: Optional[SubredditErrorCode]


@dataclass
class SubredditRulesInfo(RunInfoProtocol):
    done: bool

    def is_non_indexable(self):
        return False


def make_subreddit_rules_partition_key(subreddit_name: str):
    return f"post-rules_{subreddit_name}"
