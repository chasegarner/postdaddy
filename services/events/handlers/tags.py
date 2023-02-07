import logging

from shared.events.content import (
    CreateFileEventPayload,
    DeleteFileEventPayload,
    UpdateFileEventPayload,
)
from shared.events.context import RunnerContext
from shared.events.model import EventType


logger = logging.getLogger(__name__)


def _increment_tag_counters(
    context: RunnerContext, principal_id: str, event: CreateFileEventPayload
):
    tag_ids = event["created_file"]["tags"]
    if not tag_ids:
        return True
    for tag_id in tag_ids:
        context.tag_manager.increment_tag_count(principal_id, tag_id)

    return True


def _update_tag_counters(
    context: RunnerContext, principal_id: str, event: UpdateFileEventPayload
):
    old_version_tags = event["previous_version"]["tags"] or set()
    new_version_tags = event["current_version"]["tags"] or set()

    added_tags = new_version_tags.difference(old_version_tags)
    for tag_id in added_tags:
        context.tag_manager.increment_tag_count(principal_id, tag_id)

    removed_tags = old_version_tags.difference(new_version_tags)
    for tag_id in removed_tags:
        context.tag_manager.decrement_tag_count(principal_id, tag_id)

    return True


def _decrement_tag_counters(
    context: RunnerContext, principal_id: str, event: DeleteFileEventPayload
):
    logger.info(
        "Received file deletion event for user %s, file_id %s",
        principal_id,
        event["deleted_file"]["sk"],
    )
    tag_ids = event["deleted_file"]["tags"]
    if not tag_ids:
        return True
    for tag_id in tag_ids:
        context.tag_manager.decrement_tag_count(principal_id, tag_id)

    return True


def register_event_types():
    return {
        EventType.CREATE_FILE: _increment_tag_counters,
        EventType.UPDATE_FILE: _update_tag_counters,
        EventType.DELETE_FILE: _decrement_tag_counters,
    }
