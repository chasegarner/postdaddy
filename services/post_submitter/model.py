from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, ReadOnly, TypedDict


class NewPostPayload(TypedDict):
    event_type: ReadOnly[Literal["post"]]
    entity_id: ReadOnly[str]
    sort_key: ReadOnly[str]
    context_id: ReadOnly[str]
    user_id: ReadOnly[str]
    id: ReadOnly[str]
    account: ReadOnly[str]


class UpdateStatsPayload(TypedDict):
    event_type: ReadOnly[Literal["update-stats"]]
    entity_id: ReadOnly[str]
    sort_key: ReadOnly[str]
    post_sort_key: ReadOnly[str]
    account: ReadOnly[str]
    current_times_refreshed: ReadOnly[int | Decimal]
    reddit_post_id: ReadOnly[str]
    posted_date: ReadOnly[str]
    deleted: ReadOnly[bool]


class ConditionalDeletePostPayload(TypedDict):
    event_type: ReadOnly[Literal["deletion"]]
    entity_id: ReadOnly[str]
    analytics_sort_key: ReadOnly[str]
    post_sort_key: ReadOnly[str]
    account: ReadOnly[str]
    reddit_id: ReadOnly[str]
    karma_threshold: ReadOnly[int | None]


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
