from enum import Enum
from typing import Any, Generic, Optional, TypeVar, Union
from typing_extensions import TypedDict


class EventType(str, Enum):
    # One-time Events
    REGISTER_AUTORESPONDER = "register-autoresponder"
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"
    CONFIRM_EMAIL = "confirm-email"
    SEND_INVITE = "send-invite"
    DELETE_TEAM = "delete-team"
    # Recurring, tapers off
    AUTORESPONDER = "autoresponder"
    UPDATE_SUBMISSION_STATS = "update-stats"

    # Recurring, runs forever, but may slow down for not-active users
    UPDATE_REDDIT_ACCOUNT_INFO = "update-reddit-account-info"
    ##   INCLUDES Validating if tokens are valid
    # Recurring, runs forever
    UPDATE_SUBREDDIT_STATS = "update-subreddit-stats"

    ## PUSH_NOTIFICATIONS ??
    # One-and-done
    DELETE_SUBMISSION_IF_LT_THRESHOLD = "delete-submission-if"


# Split up the behavior for the event and event rescheduling
# A handler for each part of the behavior


class SystemEventType(str, Enum):
    INDEX_SUBREDDIT = "index-subreddit"


AllEventTypes = Union[EventType, SystemEventType]


# class EventBase(TypedDict):
#     retryable: bool
#     principal_id: str
#     context: Optional[str]
#     event_type: EventType


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}


T = TypeVar("T", bound=Union[dict[str, Any], TypedDict])
U = TypeVar("U", bound=AllEventTypes)


class EventCore(TypedDict, Generic[T, U]):
    event_type: U
    payload: T


class SystemEventCore(TypedDict, Generic[T, U]):
    event_type: U
    payload: T


class _RetryInfo(TypedDict):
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
    retry_data: Optional[_RetryInfo]
    disabled: bool


RawEvents = Union[RawEvent, RawScheduledEvent]
