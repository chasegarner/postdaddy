from typing import Literal

from typing_extensions import TypedDict

from shared.config import PaymentPeriod, PricingCategories, SubscriptionTypeLiteral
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


class SubscriptionCreatedPayload(TypedDict):
    new_tier: MarketingTier
    plan: SubscriptionTypeLiteral
    period: PaymentPeriod
    category: PricingCategories
    tier: str | None
    timestamp: str


class SubscriptionCreatedEvent(
    EventCore[SubscriptionCreatedPayload, Literal[EventType.SUBSCRIPTION_CREATED]]
):
    pass


class SubscriptionDeletedPayload(TypedDict):
    manual_cancelation: bool


class SubscriptionDeletedEvent(
    EventCore[SubscriptionDeletedPayload, Literal[EventType.SUBSCRIPTION_DELETED]]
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


class SignUpCompletedEventPayload(TypedDict):
    email_address: str
    marketing_opt_in: bool
    using_social: bool
    source: str | None
    medium: str | None
    campaign: str | None
    term: str | None
    language: str | None
    timezone: str | None
    screen_x: int | None
    screen_y: int | None
    pixel_ratio: int | None
    ip: str
    user_agent: str | None
    creation_timestamp: str


class SignUpCompletedEvent(
    EventCore[SignUpCompletedEventPayload, Literal[EventType.SIGN_UP_COMPLETED]]
):
    pass


class ConversionConsideredEventPayload(TypedDict):
    timestamp: str


class ConversionConsideredEvent(
    EventCore[
        ConversionConsideredEventPayload, Literal[EventType.CONVERSION_CONSIDERED]
    ]
):
    pass
