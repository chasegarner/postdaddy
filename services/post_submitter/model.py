from decimal import Decimal
from typing import Any, Literal, TypedDict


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
    account: str
    current_times_refreshed: int | Decimal
    reddit_post_id: str
    posted_date: str
    deleted: bool


class ConditionalDeletePostPayload(TypedDict):
    event_type: Literal["deletion"]
    entity_id: str
    analytics_sort_key: str
    account: str
    reddit_id: str
    karma_threshold: int | None


SubmissionServiceMessageTypes = (
    NewPostPayload | UpdateStatsPayload | ConditionalDeletePostPayload
)


class NonRetryableError(Exception):
    def __init__(self, reason: str, send_to_dlq: bool, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
        self.send_to_dlq = send_to_dlq
