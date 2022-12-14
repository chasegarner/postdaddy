from dataclasses import dataclass
from enum import Enum
from typing import Any, Generic, Optional, TypeVar, Union
from typing_extensions import TypedDict


class ScheduledEventStatus(str, Enum):
    SCHEDULED = "scheduled"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    ERROR = "error"
    SKIPPED = "skipped"


class EventType(str, Enum):
    # One-time Events
    REGISTER_AUTORESPONDER = "register-autoresponder"
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"
    CONFIRM_EMAIL = "confirm-email"
    SEND_INVITE = "send-invite"
    DELETE_CONTEXT = "delete-context"
    DELETE_TEAM = "delete-team"
    DELETE_FILE = "delete-file"

    # TODO: Use these to update content filesystem metadata if using media posts
    REDDIT_POST_SCHEDULED = "reddit-post-scheduled"
    REDDIT_POST_UPDATED = "reddit-post-updated"
    REDDIT_POST_COMPLETED = "reddit-post-completed"
    REDDIT_POST_CANCELED = "reddit-post-canceled"
    # Alternatively can use canceled and scheduled instead of a call to updated, but needs to be queue order agnostic

    # Recurring, tapers off
    AUTORESPONDER = "autoresponder"

    # Recurring, runs forever, but may slow down for not-active users
    UPDATE_REDDIT_ACCOUNT_INFO = "update-reddit-account-info"
    ##   INCLUDES Validating if tokens are valid
    # Recurring, runs forever
    UPDATE_SUBREDDIT_STATS = "update-subreddit-stats"

    ## PUSH_NOTIFICATIONS ??
    # One-and-done
    DELETE_SUBMISSION_IF_LT_THRESHOLD = "delete-submission-if"


class SystemEventType(str, Enum):
    INDEX_SUBREDDIT = "index-subreddit"


AllEventTypes = Union[EventType, SystemEventType]


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}


EventPayloadType = TypeVar("EventPayloadType", bound=Union[dict[str, Any], TypedDict])
EventTypeLiteral = TypeVar("EventTypeLiteral", bound=EventType)
SystemEventTypeLiteral = TypeVar("SystemEventTypeLiteral", bound=SystemEventType)


class EventCore(TypedDict, Generic[EventPayloadType, EventTypeLiteral]):
    event_type: EventTypeLiteral
    payload: EventPayloadType


class SystemEventCore(TypedDict, Generic[EventPayloadType, SystemEventTypeLiteral]):
    event_type: SystemEventTypeLiteral
    payload: EventPayloadType


class RetryInfo(TypedDict):
    current_retries: int
    max_retries: int


class RawEvent(TypedDict):
    principal_id: str
    event_type: AllEventTypes
    # retry_data: Optional[_RetryInfo]
    payload: Union[dict[str, Any], TypedDict]
    uuid: str  # To cross-reference in logs


class RawScheduledEvent(TypedDict):
    principal_id: str
    sort_key: str
    fire_date: str
    started_date: Optional[str]
    completed_date: Optional[str]
    ttl: Optional[int]
    event_type: AllEventTypes
    uuid: str
    payload: Union[dict[str, Any], TypedDict]
    retry_data: Optional[RetryInfo]
    disabled: bool
    status: ScheduledEventStatus
    runtime: Optional[float]
    exception_type: Optional[str]


RawEvents = Union[RawEvent, RawScheduledEvent]


@dataclass
class EventResult:
    success: bool
    start_time: str
    end_time: str
    runtime: float
