from dataclasses import dataclass
from enum import Enum
from typing import TypedDict

from shared.email import EmailSender
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.sqs import SqsAdapter


class EventType(str, Enum):
    REGISTER_AUTORESPONDER = "register-autoresponder"
    AUTORESPONDER = "autoresponder"
    DELETE_SCHEDULED_POSTS = "delete-scheduled-posts"
    DELETE_ACCOUNT = "delete-account"
    CONFIRM_EMAIL = "confirm-email"
    SEND_INVITE = "send-invite"


class EventBase(TypedDict):
    retryable: bool
    app_team_id: str
    context: str


class ScheduledEventBase(EventBase):
    # event_type: EventType
    sort_key: str
    next_fire_date: str
    disabled: bool


@dataclass
class RunnerContext:
    autoresponder_table_name: str
    reddit_secret: RedditSecret
    reddit_account_accessor: RedditConnectionsAccessor
    post_table_name: str
    team_table_name: str
    user_pool_id: str
    email_sender: EmailSender
    event_queue: SqsAdapter


def generate_batch_item_failures(failed_ids: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": id_} for id_ in failed_ids]}
