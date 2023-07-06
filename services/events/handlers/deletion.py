import logging

from shared.content.uc import UcDeleter
from shared.content.uc_types import UcKeys
from shared.deletion import DeleteAccountEvent, DeleteAllScheduledPostsEventPayload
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
    _context: RunnerContext,
    _principal_id: str,
    _event: DeleteAllScheduledPostsEventPayload,
) -> bool:
    logger.warning("Delete all scheduled post event received")
    # PostScheduler(context.post_table_name).delete_all_scheduled_posts(
    #     principal_id, event["context"]
    # )
    return True


def run_delete_account_event(
    _context: RunnerContext, _principal_id: str, _event: DeleteAccountEvent
) -> bool:
    return True


def run_delete_file_event(
    context: RunnerContext, principal_id: str, event: DeleteFileEventPayload
) -> bool:
    deleted_file = event["deleted_file"]
    file_id = deleted_file["sk"]
    logger.info(
        "Received file deletion event for user %s, file_id %s", principal_id, file_id
    )
    object_type, destination_prefix, raw_id = file_id.split("_", maxsplit=2)
    if object_type == "file" and destination_prefix == "uc":
        _delete_file_from_uploadcare(context.uc_secret, raw_id)

    context.content_filesystem.delete_all_file_data(
        deleted_file["pid"], file_id, deleted_file["filename"]
    )

    return True


def _delete_file_from_uploadcare(uploadcare_secret: UcKeys, raw_id: str):
    uc_deleter = UcDeleter(uploadcare_secret)
    uc_deleter.delete_file(raw_id)
