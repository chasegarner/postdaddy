import logging

from shared.deletion import DeleteAccountEvent, DeleteAllScheduledPostsEvent
from shared.events.context import RunnerContext
from shared.events.model import EventType
from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.DELETE_SCHEDULED_POSTS: run_delete_scheduled_posts_event,
        EventType.DELETE_ACCOUNT: run_delete_account_event,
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
