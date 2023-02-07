import logging

from shared.content.uc import UcDeleter
from shared.deletion import (
    DeleteAccountEvent,
    DeleteAllScheduledPostsEventPayload,
)
from shared.events.content import DeleteFileEventPayload
from shared.events.context import RunnerContext
from shared.events.model import EventType

# from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.DELETE_SCHEDULED_POSTS: run_delete_scheduled_posts_event,
        EventType.DELETE_ACCOUNT: run_delete_account_event,
        EventType.DELETE_FILE: run_delete_file_event,
    }


def run_delete_scheduled_posts_event(
    context: RunnerContext,
    principal_id: str,
    event: DeleteAllScheduledPostsEventPayload,
):
    logger.warning("Delete all scheduled post event received")
    # PostScheduler(context.post_table_name).delete_all_scheduled_posts(
    #     principal_id, event["context"]
    # )
    return True


def run_delete_account_event(
    context: RunnerContext, principal_id: str, event: DeleteAccountEvent
):
    return True


def run_delete_file_event(
    context: RunnerContext, principal_id: str, event: DeleteFileEventPayload
):
    file_id = event["deleted_file"]["sk"]
    logger.info(
        "Received file deletion event for user %s, file_id %s", principal_id, file_id
    )
    object_type, destination_prefix, raw_id = file_id.split("_", maxsplit=2)
    if object_type == "file" and destination_prefix == "uc":
        uc_deleter = UcDeleter(context.uc_secret)
        uc_deleter.delete_file(raw_id)
    return True
