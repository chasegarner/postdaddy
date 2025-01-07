import logging
from typing import Final

from shared.events.content import (
    CreateFileEventPayload,
    DeleteFileEventPayload,
    UpdateFileEventPayload,
)
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType

logger: Final = logging.getLogger(__name__)


def _increment_tag_counters(
    context: RunnerContext,
    principal_id: str,
    event: CreateFileEventPayload,
    _event_info: EventInfo,
) -> bool:
    tag_values = event["created_file"]["tags"]
    if not tag_values:
        return True

    context.tag_manager.increment_tags(principal_id, frozenset(tag_values))

    return True


def _update_tag_counters(
    context: RunnerContext,
    principal_id: str,
    event: UpdateFileEventPayload,
    _event_info: EventInfo,
) -> bool:
    old_version_tags = frozenset(event["previous_version"]["tags"])
    new_version_tags = frozenset(event["current_version"]["tags"])

    added_tags = new_version_tags.difference(old_version_tags)
    if added_tags:
        context.tag_manager.increment_tags(principal_id, added_tags)

    removed_tags = old_version_tags.difference(new_version_tags)
    if removed_tags:
        context.tag_manager.decrement_tags(principal_id, removed_tags)

    return True


def _decrement_tag_counters(
    context: RunnerContext,
    principal_id: str,
    event: DeleteFileEventPayload,
    _event_info: EventInfo,
) -> bool:
    logger.info(
        "Received file deletion event for user %s, file_id %s",
        principal_id,
        event["deleted_file"]["sk"],
    )
    tag_values = event["deleted_file"]["tags"]
    if not tag_values:
        return True

    context.tag_manager.decrement_tags(principal_id, frozenset(tag_values))

    return True


def register_event_types():
    return {
        EventType.CREATE_FILE: _increment_tag_counters,
        EventType.UPDATE_FILE: _update_tag_counters,
        EventType.DELETE_FILE: _decrement_tag_counters,
    }
