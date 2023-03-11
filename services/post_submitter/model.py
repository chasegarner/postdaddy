from decimal import Decimal
from typing import Any, Literal, Optional, TypedDict

from shared import post_model as shared_model


class NewPostPayload(TypedDict):
    event_type: Literal["post"]
    entity_id: str
    context_id: str
    user_id: str
    sort_key: str
    id: str
    account: str
    content: shared_model.DynamoPostContent
    deletion_options: Optional[shared_model.RawDeletionOptions]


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
    karma_threshold: Optional[int]


SubmissionServiceMessageTypes = (
    NewPostPayload | UpdateStatsPayload | ConditionalDeletePostPayload
)


class NonRetryableError(Exception):
    def __init__(self, reason: str, send_to_dlq: bool, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
        self.send_to_dlq = send_to_dlq
