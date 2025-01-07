from decimal import Decimal
from enum import StrEnum
from typing import Literal, ReadOnly, TypedDict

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
    entity_id: ReadOnly[str]
    context_id: ReadOnly[str]
    sort_key: ReadOnly[str]
    composite_key: ReadOnly[str]
    calendar_key: ReadOnly[str]
    date_updated: ReadOnly[str]
    created_by: ReadOnly[str]
    last_updated_by: ReadOnly[str]
    date_created: ReadOnly[str]
    posted_date: ReadOnly[str | None]
    id: ReadOnly[str]
    type: ReadOnly[PostType]
    url: ReadOnly[str | None]
    caveats: ReadOnly[list[str]]


class CompletedPostMixin(TypedDict):
    lifecycle: ReadOnly[Literal[LifecycleStatus.COMPLETED]]
    fire_date: ReadOnly[str]
    status: ReadOnly[Literal[PostStatus.COMPLETED]]


class AttentionPostMixin(TypedDict):
    lifecycle: ReadOnly[Literal[LifecycleStatus.ATTENTION]]
    fire_date: ReadOnly[str]
    status: ReadOnly[Literal[PostStatus.CANCELED, PostStatus.FAILED]]
    failure_codes: ReadOnly[list[str]]


class ScheduledPostMixin(TypedDict):
    lifecycle: ReadOnly[Literal[LifecycleStatus.SCHEDULED]]
    fire_date: ReadOnly[str]
    status: ReadOnly[
        Literal[PostStatus.PENDING, PostStatus.RESCHEDULED, PostStatus.SCHEDULED]
    ]


class DraftPostMixin(TypedDict):
    lifecycle: ReadOnly[Literal[LifecycleStatus.DRAFT]]
    status: ReadOnly[Literal["draft"]]


class AnalyticsMetadataBase(TypedDict):
    # The user or team ID
    entity_id: ReadOnly[str]
    # Used for generating the analytics view
    # "analytics_<context_id>_<post_date>_<post_uuid>"
    sort_key: ReadOnly[str]
    # composite_key required for fire_date index
    composite_key: ReadOnly[str]
    post_sort_key: ReadOnly[str]
    posted_date: ReadOnly[str]
    last_refreshed: ReadOnly[str]
    times_refreshed: ReadOnly[int | Decimal]
    deleted: ReadOnly[bool]
    fire_date: ReadOnly[str | None]
    type: ReadOnly[Literal["analytics"]]


class DeletionMetadataBase(TypedDict):
    entity_id: ReadOnly[str]
    sort_key: ReadOnly[str]
    # composite_key required for fire_date index
    composite_key: ReadOnly[str]
    post_sort_key: ReadOnly[str]
    analytics_sort_key: ReadOnly[str]
    fire_date: ReadOnly[str]
    type: ReadOnly[Literal["deletion"]]


CancelPostFailureCode = Literal[
    "PD_MORE_THAN_ONE_POST_IN_TIMESLOT",
    "PD_POST_LIMIT_EXCEEDED",
    "PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED",
]
