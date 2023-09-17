from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, TypedDict


class NewPostPayload(TypedDict):
    event_type: Literal["post"]
    entity_id: str
    sort_key: str
    context_id: str
    user_id: str
    id: str
    account: str


class UpdateStatsPayload(TypedDict):
    event_type: Literal["update-stats"]
    entity_id: str
    sort_key: str
    post_sort_key: str
    account: str
    current_times_refreshed: int | Decimal
    reddit_post_id: str
    posted_date: str
    deleted: bool


class ConditionalDeletePostPayload(TypedDict):
    event_type: Literal["deletion"]
    entity_id: str
    analytics_sort_key: str
    post_sort_key: str
    account: str
    reddit_id: str
    karma_threshold: int | None


SubmissionServiceMessageTypes = (
    NewPostPayload | UpdateStatsPayload | ConditionalDeletePostPayload
)


@dataclass(frozen=True)
class FallbackSubreddit:
    display_name: str


@dataclass(frozen=True)
class FallbackSubmission:
    id: str
    created_utc: float
    score: int
    num_comments: int
    author: str
    title: str
    subreddit: FallbackSubreddit
    permalink: str
