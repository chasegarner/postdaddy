from typing import Literal

from typing_extensions import TypedDict

from shared.content.filesystem import RawFileRecord
from shared.events.model import EventCore, EventType


class CreateFileEventPayload(TypedDict):
    created_file: RawFileRecord


class CreateFileEvent(
    EventCore[CreateFileEventPayload, Literal[EventType.CREATE_FILE]]
):
    pass


class DeleteFileEventPayload(TypedDict):
    deleted_file: RawFileRecord


class DeleteFileEvent(
    EventCore[DeleteFileEventPayload, Literal[EventType.DELETE_FILE]]
):
    pass


class UpdateFileEventPayload(TypedDict):
    previous_version: RawFileRecord
    current_version: RawFileRecord


class UpdateFileEvent(
    EventCore[UpdateFileEventPayload, Literal[EventType.UPDATE_FILE]]
):
    pass
