from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType


class SubscriptionDowngradedEventPayload(TypedDict):
    subscription_id: str
    new_variant_id: str


class SubscriptionDowngradedEvent(
    EventCore[
        SubscriptionDowngradedEventPayload, Literal[EventType.SUBSCRIPTION_DOWNGRADED]
    ]
):
    pass
