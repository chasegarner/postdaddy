from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType
from shared.marketing.model import MarketingEmailType, MarketingTier


class UserNameUpdatedEventPayload(TypedDict):
    name: str


class UserNameUpdatedEvent(
    EventCore[UserNameUpdatedEventPayload, Literal[EventType.UPDATE_USER_NAME]]
):
    pass


class UserEmailAddressUpdatedEventPayload(TypedDict):
    email_address: str


class UserEmailAddressUpdatedEvent(
    EventCore[
        UserEmailAddressUpdatedEventPayload,
        Literal[EventType.UPDATE_USER_EMAIL_ADDRESS],
    ]
):
    pass


class EmailVerifiedEventPayload(TypedDict):
    email_address: str


class EmailVerifiedEvent(
    EventCore[EmailVerifiedEventPayload, Literal[EventType.CONFIRM_EMAIL]]
):
    pass


class UserMarketingTierUpdatedPayload(TypedDict):
    contact_id: int
    old_tier: MarketingTier
    new_tier: MarketingTier


class UserMarketingTierUpdatedEvent(
    EventCore[
        UserMarketingTierUpdatedPayload, Literal[EventType.UPDATE_USER_MARKETING_TIER]
    ]
):
    pass


class UpdateUserSubscriptionPayload(TypedDict):
    contact_id: int
    marketing_tier: MarketingTier
    email_type: MarketingEmailType


class SubscribeUserToListEvent(
    EventCore[UpdateUserSubscriptionPayload, Literal[EventType.SUBSCRIBE_USER_TO_LIST]]
):
    pass


class UnsubscribeUserFromListEvent(
    EventCore[
        UpdateUserSubscriptionPayload, Literal[EventType.UNSUBSCRIBE_USER_FROM_LIST]
    ]
):
    pass
