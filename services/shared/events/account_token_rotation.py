from typing import Literal, ReadOnly, TypedDict

from shared.events.model import EventCore, EventType


class RotateConnectionTokenEventPayload(TypedDict):
    entity_id: ReadOnly[str]
    context_id: ReadOnly[str]  # Not really needed
    service: ReadOnly[str]
    username: ReadOnly[str]


class RotateConnectionTokenEvent(
    EventCore[
        RotateConnectionTokenEventPayload, Literal[EventType.ROTATE_CONNECTION_TOKEN]
    ]
):
    pass
