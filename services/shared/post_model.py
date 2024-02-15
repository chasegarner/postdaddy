from decimal import Decimal
from enum import StrEnum
from typing import Literal, TypedDict

PostType = Literal["standalone", "content"]


class LifecycleStatus(StrEnum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    ATTENTION = "attention"
    DRAFT = "draft"


class PostStatus(StrEnum):
    SCHEDULED = "scheduled"
    RESCHEDULED = "rescheduled"
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELED = "canceled"


class PostMetadataBase(TypedDict):
    entity_id: str
    context_id: str
    sort_key: str
    composite_key: str
    calendar_key: str
    date_updated: str
    created_by: str
    last_updated_by: str
    date_created: str
    posted_date: str | None
    id: str
    type: PostType
    url: str | None
    caveats: list[str]


class CompletedPostMixin(TypedDict):
    lifecycle: Literal[LifecycleStatus.COMPLETED]
    fire_date: str
    status: Literal[PostStatus.COMPLETED]


class AttentionPostMixin(TypedDict):
    lifecycle: Literal[LifecycleStatus.ATTENTION]
    fire_date: str
    status: Literal[PostStatus.CANCELED, PostStatus.FAILED]
    failure_codes: list[str]


class ScheduledPostMixin(TypedDict):
    lifecycle: Literal[LifecycleStatus.SCHEDULED]
    fire_date: str
    status: Literal[PostStatus.PENDING, PostStatus.RESCHEDULED, PostStatus.SCHEDULED]


class DraftPostMixin(TypedDict):
    lifecycle: Literal[LifecycleStatus.DRAFT]
    status: Literal["draft"]


class AnalyticsMetadataBase(TypedDict):
    # The user or team ID
    entity_id: str
    # Used for generating the analytics view
    # "analytics_<context_id>_<post_date>_<post_uuid>"
    sort_key: str
    # composite_key required for fire_date index
    composite_key: str
    post_sort_key: str
    posted_date: str
    last_refreshed: str
    times_refreshed: int | Decimal
    deleted: bool
    fire_date: str | None
    type: Literal["analytics"]


class DeletionMetadataBase(TypedDict):
    entity_id: str
    sort_key: str
    # composite_key required for fire_date index
    composite_key: str
    post_sort_key: str
    analytics_sort_key: str
    fire_date: str
    type: Literal["deletion"]


CancelPostFailureCode = Literal[
    "PD_MORE_THAN_ONE_POST_IN_TIMESLOT",
    "PD_POST_LIMIT_EXCEEDED",
    "PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED",
]
