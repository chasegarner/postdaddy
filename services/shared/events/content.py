from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType


# This is used instead of the entire file record since sets cannot be serialized (tags field)
class FileRecordData(TypedDict):
    pid: str
    sk: str
    tags: list[str]
    filename: str


class CreateFileEventPayload(TypedDict):
    created_file: FileRecordData


class CreateFileEvent(
    EventCore[CreateFileEventPayload, Literal[EventType.CREATE_FILE]]
):
    pass


class DeleteFileEventPayload(TypedDict):
    deleted_file: FileRecordData


class DeleteFileEvent(
    EventCore[DeleteFileEventPayload, Literal[EventType.DELETE_FILE]]
):
    pass


class DelayedDeleteFileEventPayload(TypedDict):
    uuid: str


class DelayedDeleteFileEvent(
    EventCore[DelayedDeleteFileEventPayload, Literal[EventType.DELETE_FILE_DELAYED]]
):
    pass


class UpdateFileEventPayload(TypedDict):
    previous_version: FileRecordData
    current_version: FileRecordData


class UpdateFileEvent(
    EventCore[UpdateFileEventPayload, Literal[EventType.UPDATE_FILE]]
):
    pass
