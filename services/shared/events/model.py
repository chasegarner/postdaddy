from collections.abc import Mapping
from dataclasses import KW_ONLY, dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Any, Generic, Literal, TypedDict, TypeVar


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
    EXECUTE_SUBSCRIPTION_DOWNGRADE = "execute-subscription-downgrade"

    ACCOUNT_LIMIT_CHANGE_ALERT = "account-limit-change-alert"

    SIGN_UP_COMPLETED = "sign-up-completed"

    CONVERSION_CONSIDERED = "conversion-considered"

    # For testing
    NOP = "nop"


# class SystemEventType(StrEnum):
#     INDEX_SUBREDDIT = "index-subreddit"


# AllEventTypes = EventType | SystemEventType


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}


EventPayloadType = TypeVar("EventPayloadType", bound=Mapping[str, Any])
EventTypeLiteral = TypeVar("EventTypeLiteral", bound=EventType)
# SystemEventTypeLiteral = TypeVar("SystemEventTypeLiteral", bound=SystemEventType)


class EventCore(TypedDict, Generic[EventPayloadType, EventTypeLiteral]):
    event_type: EventTypeLiteral
    payload: EventPayloadType


# class SystemEventCore(TypedDict, Generic[EventPayloadType, SystemEventTypeLiteral]):
#     event_type: SystemEventTypeLiteral
#     payload: EventPayloadType


class _FixedTimeRetryStrategy(TypedDict):
    type: Literal["fixed"]
    offset_in_minutes: int | Decimal


class _ExponentialBackoffRetryStrategy(TypedDict):
    type: Literal["exp"]
    minimum_delay_in_minutes: int | Decimal
    maximum_delay_in_minutes: int | Decimal


RetryStrategy = _FixedTimeRetryStrategy | _ExponentialBackoffRetryStrategy


class ScheduledRetryInfo(TypedDict):
    current_retries: int | Decimal
    max_retries: int | Decimal
    strategy: RetryStrategy


class OneTimeRetryInfo(TypedDict):
    current_retries: int | Decimal
    max_retries: int | Decimal
    # delay_in_seconds: int | Decimal | None


class RawEvent(TypedDict):
    principal_id: str
    event_type: EventType
    retry_data: OneTimeRetryInfo | None
    payload: Mapping[str, Any]
    uuid: str  # To cross-reference in logs


class RawScheduledEvent(TypedDict):
    principal_id: str
    sort_key: str
    fire_date: str
    started_date: str | None
    completed_date: str | None
    event_type: EventType
    uuid: str
    payload: Mapping[str, Any]
    retry_data: ScheduledRetryInfo | None
    status: ScheduledEventStatus
    runtime: float | None
    enqueue_lock: int | Decimal
    lookup_key: str


class RawRecurringScheduledEvent(RawScheduledEvent):
    recurring: Literal[True]
    disabled: bool
    ttl: int | Decimal | None


RawEvents = RawEvent | RawScheduledEvent | RawRecurringScheduledEvent


@dataclass(frozen=True)
class EventInfo:
    _: KW_ONLY
    is_retryable: bool
    current_attempt: int
    max_attempts: int


@dataclass
class EventResult:
    _: KW_ONLY
    success: bool
    start_time: str
    end_time: str
    runtime: float
