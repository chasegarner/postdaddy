from enum import Enum
from typing import Optional, TypedDict


class EventType(str, Enum):
    REGISTER_AUTORESPONDER = "register-autoresponder"
    AUTORESPONDER = "autoresponder"
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"
    CONFIRM_EMAIL = "confirm-email"
    SEND_INVITE = "send-invite"
    DELETE_TEAM = "delete-team"


class EventBase(TypedDict):
    retryable: bool
    principal_id: str
    context: Optional[str]
    event_type: EventType


class ScheduledEventBase(EventBase):
    sort_key: str
    next_fire_date: str
    disabled: bool


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}
