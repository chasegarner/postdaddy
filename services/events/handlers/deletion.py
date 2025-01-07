import logging
from typing import Final

from shared.content.uc import UploadcareAdapter
from shared.content.uc_types import UcKeys
from shared.events.content import DelayedDeleteFileEventPayload, DeleteFileEventPayload
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType

logger: Final = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.DELETE_FILE: run_delete_file_event,
        EventType.DELETE_FILE_DELAYED: run_delayed_delete_file_event,
    }


def run_delete_file_event(
    context: RunnerContext,
    principal_id: str,
    event: DeleteFileEventPayload,
    _event_info: EventInfo,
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


def run_delayed_delete_file_event(
    context: RunnerContext,
    _principal_id: str,
    event: DelayedDeleteFileEventPayload,
    _event_info: EventInfo,
) -> bool:
    _delete_file_from_uploadcare(context.uc_secret, event["uuid"])
    return True


def _delete_file_from_uploadcare(uploadcare_secret: UcKeys, raw_id: str):
    uc_deleter = UploadcareAdapter(uploadcare_secret)
    uc_deleter.delete_file(raw_id)
