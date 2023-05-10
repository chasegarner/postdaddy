from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType


class RotateConnectionTokenEventPayload(TypedDict):
    entity_id: str
    context_id: str  # Not really needed
    service: str
    username: str


class RotateConnectionTokenEvent(
    EventCore[
        RotateConnectionTokenEventPayload, Literal[EventType.ROTATE_CONNECTION_TOKEN]
    ]
):
    pass
