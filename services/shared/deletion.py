from typing import Literal, Union
from typing_extensions import TypedDict

from shared.event_manager import EventManager
from shared.events.model import EventCore, EventType


class DeleteAllScheduledPostsEventPayload(TypedDict):
    initiated_by: str


class DeleteAllScheduledPostsEvent(
    EventCore[
        DeleteAllScheduledPostsEventPayload, Literal[EventType.DELETE_SCHEDULED_POSTS]
    ]
):
    pass


class DeleteAccountEventPayload(TypedDict):
    pass


class DeleteAccountEvent(
    EventCore[DeleteAccountEventPayload, Literal[EventType.DELETE_ACCOUNT]]
):
    pass


DeleteEventType = Union[DeleteAllScheduledPostsEvent, DeleteAccountEvent]


def run_delete_all_scheduled_posts_event(
    principal_id: str, context: str, user_id: str, event_manager: EventManager
):
    payload: DeleteAllScheduledPostsEvent = {
        "event_type": EventType.DELETE_SCHEDULED_POSTS,
        "payload": {"initiated_by": user_id},
    }
    event_manager.run_event(principal_id, payload)
