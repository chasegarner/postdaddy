import logging
from typing import Union

from shared.events.context import RunnerContext
from shared.events.model import EventBase, EventType
from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


class DeleteAllScheduledPostsEvent(EventBase):
    initiated_by: str


class DeleteAccountEvent(EventBase):
    pass


DeleteEventType = Union[DeleteAllScheduledPostsEvent, DeleteAccountEvent]


def make_delete_scheduled_posts_event(
    principal_id: str, context: str, user_id: str
) -> DeleteAllScheduledPostsEvent:
    return {
        "principal_id": principal_id,
        "retryable": False,
        "context": context,
        "event_type": EventType.DELETE_SCHEDULED_POSTS,
        "initiated_by": user_id,
    }


def run_delete_scheduled_posts_event(
    context: RunnerContext, event: DeleteAllScheduledPostsEvent
):
    logger.warn("Delete all scheduled post event received")
    logger.warn(event)
    if False:
        PostScheduler(context.post_table_name).delete_all_scheduled_posts(
            event["principal_id"], event["context"]
        )


def run_delete_account_event(context: RunnerContext, event: DeleteAccountEvent):
    pass


def register_event_types():
    return {
        EventType.DELETE_SCHEDULED_POSTS: run_delete_scheduled_posts_event,
        EventType.DELETE_ACCOUNT: run_delete_account_event,
    }
