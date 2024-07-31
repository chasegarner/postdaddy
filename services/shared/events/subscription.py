from typing import Literal, TypedDict

from shared.events.model import EventCore, EventType


class SubscriptionDowngradedEventPayload(TypedDict):
    subscription_id: str
    new_variant_id: str


class SubscriptionDowngradedEvent(
    EventCore[
        SubscriptionDowngradedEventPayload,
        Literal[EventType.EXECUTE_SUBSCRIPTION_DOWNGRADE],
    ]
):
    pass
