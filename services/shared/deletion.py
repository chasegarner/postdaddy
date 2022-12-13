from typing import Literal, Union
from typing_extensions import TypedDict

from shared.event_manager import EventManager
from shared.events.model import EventCore, EventType
from shared.principal import Principal


class DeleteAllScheduledPostsEventPayload(TypedDict):
    initiated_by: str
    context: str


class DeleteAllScheduledPostsEvent(
    EventCore[
        DeleteAllScheduledPostsEventPayload, Literal[EventType.DELETE_SCHEDULED_POSTS]
    ]
):
    pass


class _DeleteAccountEventPayload(TypedDict):
    pass


class DeleteAccountEvent(
    EventCore[_DeleteAccountEventPayload, Literal[EventType.DELETE_ACCOUNT]]
):
    pass


class _DeleteFileEventPayload(TypedDict):
    file_id: str


class DeleteFileEvent(
    EventCore[_DeleteFileEventPayload, Literal[EventType.DELETE_FILE]]
):
    pass


DeleteEventType = Union[
    DeleteAllScheduledPostsEvent, DeleteAccountEvent, DeleteFileEvent
]


def run_delete_all_scheduled_posts_event(
    principal: Principal, event_manager: EventManager
):
    payload: DeleteAllScheduledPostsEvent = {
        "event_type": EventType.DELETE_SCHEDULED_POSTS,
        "payload": {"initiated_by": principal.user_id, "context": principal.context_id},
    }
    event_manager.run_event(principal.entity_id, payload)


def run_delete_file_event(
    principal: Principal, event_manager: EventManager, file_id: str
):
    payload: DeleteFileEvent = {
        "event_type": EventType.DELETE_FILE,
        "payload": {"file_id": file_id},
    }
    event_manager.run_event(principal.entity_id, payload)
