from dataclasses import dataclass
from enum import Enum
from typing import TypedDict

from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret


class EventType(str, Enum):
    REGISTER_AUTORESPONDER = "register-autoresponder"
    AUTORESPONDER = "autoresponder"
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"


class EventBase(TypedDict):
    retryable: bool


class ScheduledEventBase(EventBase):
    # event_type: EventType
    app_team_id: str
    sort_key: str
    next_fire_date: str
    disabled: bool


@dataclass
class RunnerContext:
    autoresponder_table_name: str
    reddit_secret: RedditSecret
    reddit_account_accessor: RedditConnectionsAccessor


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}
