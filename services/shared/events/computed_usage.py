from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType


class UpdateEntityStartDateEventPayload(TypedDict):
    entity_id: str
    date: str


class UpdateEntityStartDateEvent(
    EventCore[
        UpdateEntityStartDateEventPayload, Literal[EventType.UPDATE_ENTITY_START_DATE]
    ]
):
    pass
