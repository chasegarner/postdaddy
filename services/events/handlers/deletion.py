import logging

from pyuploadcare import Uploadcare

from shared.deletion import (
    DeleteAccountEvent,
    DeleteAllScheduledPostsEventPayload,
    DeleteFileEvent,
)
from shared.events.context import RunnerContext
from shared.events.model import EventType
from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.DELETE_SCHEDULED_POSTS: run_delete_scheduled_posts_event,
        EventType.DELETE_ACCOUNT: run_delete_account_event,
        EventType.DELETE_FILE: run_delete_file_event,
        # EventType.REJECT_FILE_UPLOADCARE: _run_reject_file_event_uploadcare,
    }


def run_delete_scheduled_posts_event(
    context: RunnerContext,
    principal_id: str,
    event: DeleteAllScheduledPostsEventPayload,
):
    logger.warn("Delete all scheduled post event received")
    PostScheduler(context.post_table_name).delete_all_scheduled_posts(
        principal_id, event["context"]
    )
    return True


def run_delete_account_event(
    context: RunnerContext, principal_id: str, event: DeleteAccountEvent
):
    return True


def run_delete_file_event(
    context: RunnerContext, principal_id: str, event: DeleteFileEvent
):
    file_id = event["payload"]["file_id"]
    logger.info(
        "Received file deletion event for user %s, file_id %s", principal_id, file_id
    )
    destination_prefix, raw_id = file_id.split("_", maxsplit=1)
    if destination_prefix == "uc":
        uc_adapter = Uploadcare(
            context.uc_secret["public_key"], context.uc_secret["secret_key"]
        )
        try:
            uc_adapter.delete_files([raw_id])
        except Exception:
            logger.exception("Failed to delete a file from Uploadcare")
    return True
