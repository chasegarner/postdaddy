from collections.abc import Mapping
from dataclasses import KW_ONLY, dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Any, Generic, Literal, ReadOnly, TypedDict, TypeVar


class ScheduledEventStatus(StrEnum):
    SCHEDULED = "scheduled"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    ERROR = "error"
    SKIPPED = "skipped"


class EventType(StrEnum):
    # One-time Events
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"
    CONFIRM_EMAIL = "confirm-email"
    SEND_INVITE = "send-invite"
    DELETE_CONTEXT = "delete-context"
    DELETE_TEAM = "delete-team"

    CREATE_FILE = "create-file"
    UPDATE_FILE = "update-file"
    DELETE_FILE = "delete-file"
    DELETE_FILE_DELAYED = "delete-file-delayed"

    # Used to update content filesystem metadata if using media posts
    REDDIT_POST_CREATED = "reddit-post-created"
    REDDIT_POST_UPDATED = "reddit-post-updated"
    REDDIT_POST_DELETED = "reddit-post-deleted"

    ROTATE_CONNECTION_TOKEN = "rotate-connection-token"  # noqa: S105

    UPDATE_ENTITY_START_DATE = "update-entity-start-date"

    UPDATE_USER_NAME = "update-user-name"
    UPDATE_USER_EMAIL_ADDRESS = "update-user-email-address"
    SUBSCRIBE_USER_TO_LIST = "subscribe-user-to-list"
    UNSUBSCRIBE_USER_FROM_LIST = "unsubscribe-user-from-list"

    SUBSCRIPTION_CREATED = "subscription-created"
    SUBSCRIPTION_DELETED = "subscription-deleted"
    SUBSCRIPTION_DOWNGRADED = "subscription-downgraded"

    SIGN_UP_COMPLETED = "sign-up-completed"

    CONVERSION_CONSIDERED = "conversion-considered"

    # For testing
    NOP = "nop"


EventPayloadType = TypeVar("EventPayloadType", bound=Mapping[str, Any])
EventTypeLiteral = TypeVar("EventTypeLiteral", bound=EventType)


class EventCore(TypedDict, Generic[EventPayloadType, EventTypeLiteral]):
    event_type: ReadOnly[EventTypeLiteral]
    payload: ReadOnly[EventPayloadType]


class _FixedTimeRetryStrategy(TypedDict):
    type: ReadOnly[Literal["fixed"]]
    offset_in_minutes: ReadOnly[int | Decimal]


class _ExponentialBackoffRetryStrategy(TypedDict):
    type: ReadOnly[Literal["exp"]]
    minimum_delay_in_minutes: ReadOnly[int | Decimal]
    maximum_delay_in_minutes: ReadOnly[int | Decimal]


RetryStrategy = _FixedTimeRetryStrategy | _ExponentialBackoffRetryStrategy


class ScheduledRetryInfo(TypedDict):
    current_retries: ReadOnly[int | Decimal]
    max_retries: ReadOnly[int | Decimal]
    strategy: ReadOnly[RetryStrategy]


class OneTimeRetryInfo(TypedDict):
    current_retries: ReadOnly[int | Decimal]
    max_retries: ReadOnly[int | Decimal]
    # delay_in_seconds: ReadOnly[int | Decimal | None]


class RawEvent(TypedDict):
    principal_id: ReadOnly[str]
    event_type: ReadOnly[EventType]
    retry_data: ReadOnly[OneTimeRetryInfo | None]
    payload: ReadOnly[Mapping[str, Any]]
    uuid: ReadOnly[str]  # To cross-reference in logs


class RawScheduledEvent(TypedDict):
    principal_id: ReadOnly[str]
    sort_key: ReadOnly[str]
    fire_date: ReadOnly[str]
    started_date: ReadOnly[str | None]
    completed_date: ReadOnly[str | None]
    event_type: ReadOnly[EventType]
    uuid: ReadOnly[str]
    payload: ReadOnly[Mapping[str, Any]]
    retry_data: ReadOnly[ScheduledRetryInfo | None]
    status: ReadOnly[ScheduledEventStatus]
    runtime: ReadOnly[float | None]
    enqueue_lock: ReadOnly[int | Decimal]
    lookup_key: ReadOnly[str]


class RawRecurringScheduledEvent(RawScheduledEvent):
    recurring: ReadOnly[Literal[True]]
    disabled: ReadOnly[bool]
    ttl: ReadOnly[int | Decimal | None]


RawEvents = RawEvent | RawScheduledEvent | RawRecurringScheduledEvent


@dataclass(frozen=True)
class EventInfo:
    _: KW_ONLY
    is_retryable: bool
    current_attempt: int
    max_attempts: int


@dataclass(frozen=True)
class EventResult:
    _: KW_ONLY
    success: bool
    start_time: str
    end_time: str
    runtime: float


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}
