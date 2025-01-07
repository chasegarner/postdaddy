from typing import Literal, ReadOnly, TypedDict

from shared.events.model import EventCore, EventType


class SubscriptionDowngradedEventPayload(TypedDict):
    subscription_id: ReadOnly[str]
    new_variant_id: ReadOnly[str]


class SubscriptionDowngradedEvent(
    EventCore[
        SubscriptionDowngradedEventPayload, Literal[EventType.SUBSCRIPTION_DOWNGRADED]
    ]
):
    pass
