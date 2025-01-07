from typing import Literal, ReadOnly, TypedDict

from shared.events.model import EventCore, EventType


class UpdateEntityStartDateEventPayload(TypedDict):
    entity_id: ReadOnly[str]
    date: ReadOnly[str]


class UpdateEntityStartDateEvent(
    EventCore[
        UpdateEntityStartDateEventPayload, Literal[EventType.UPDATE_ENTITY_START_DATE]
    ]
):
    pass
