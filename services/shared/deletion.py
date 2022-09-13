import logging
from typing import Literal, Union
from typing_extensions import TypedDict

from shared.events.context import RunnerContext
from shared.events.model import EventCore, EventType
from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


class DeleteAllScheduledPostsEventPayload(TypedDict):
    initiated_by: str


class DeleteAllScheduledPostsEvent(
    EventCore[
        DeleteAllScheduledPostsEventPayload, Literal[EventType.DELETE_SCHEDULED_POSTS]
    ]
):
    pass


class DeleteAccountEventPayload(TypedDict):
    pass


class DeleteAccountEvent(
    EventCore[DeleteAccountEventPayload, Literal[EventType.DELETE_ACCOUNT]]
):
    pass


DeleteEventType = Union[DeleteAllScheduledPostsEvent, DeleteAccountEvent]


def make_delete_scheduled_posts_event(
    principal_id: str, context: str, user_id: str
) -> DeleteAllScheduledPostsEvent:
    return {
        "event_type": EventType.DELETE_SCHEDULED_POSTS,
        "payload": {"initiated_by": user_id},
    }


def run_delete_scheduled_posts_event(
    context: RunnerContext, principal_id: str, event: DeleteAllScheduledPostsEvent
):
    logger.warn("Delete all scheduled post event received")
    logger.warn(event)
    if False:
        PostScheduler(context.post_table_name).delete_all_scheduled_posts(
            event["principal_id"], event["context"]
        )
    return True


def run_delete_account_event(
    context: RunnerContext, principal_id: str, event: DeleteAccountEvent
):
    return True


def register_event_types():
    return {
        EventType.DELETE_SCHEDULED_POSTS: run_delete_scheduled_posts_event,
        EventType.DELETE_ACCOUNT: run_delete_account_event,
    }
