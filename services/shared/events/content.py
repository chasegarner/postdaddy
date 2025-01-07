from typing import Literal, ReadOnly, TypedDict

from shared.events.model import EventCore, EventType


# This is used instead of the entire file record since sets cannot be serialized (tags field)
class FileRecordData(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    tags: ReadOnly[list[str]]
    filename: ReadOnly[str]


class CreateFileEventPayload(TypedDict):
    created_file: ReadOnly[FileRecordData]


class CreateFileEvent(
    EventCore[CreateFileEventPayload, Literal[EventType.CREATE_FILE]]
):
    pass


class DeleteFileEventPayload(TypedDict):
    deleted_file: ReadOnly[FileRecordData]


class DeleteFileEvent(
    EventCore[DeleteFileEventPayload, Literal[EventType.DELETE_FILE]]
):
    pass


class DelayedDeleteFileEventPayload(TypedDict):
    uuid: ReadOnly[str]


class DelayedDeleteFileEvent(
    EventCore[DelayedDeleteFileEventPayload, Literal[EventType.DELETE_FILE_DELAYED]]
):
    pass


class UpdateFileEventPayload(TypedDict):
    previous_version: ReadOnly[FileRecordData]
    current_version: ReadOnly[FileRecordData]


class UpdateFileEvent(
    EventCore[UpdateFileEventPayload, Literal[EventType.UPDATE_FILE]]
):
    pass
