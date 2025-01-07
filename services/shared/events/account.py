from typing import Literal, ReadOnly, TypedDict

from shared.config import PaymentPeriod, PricingCategories, SubscriptionTypeLiteral
from shared.events.model import EventCore, EventType
from shared.marketing.model import MarketingEmailType, MarketingTier


class UserNameUpdatedEventPayload(TypedDict):
    name: ReadOnly[str]


class UserNameUpdatedEvent(
    EventCore[UserNameUpdatedEventPayload, Literal[EventType.UPDATE_USER_NAME]]
):
    pass


class UserEmailAddressUpdatedEventPayload(TypedDict):
    email_address: ReadOnly[str]


class UserEmailAddressUpdatedEvent(
    EventCore[
        UserEmailAddressUpdatedEventPayload,
        Literal[EventType.UPDATE_USER_EMAIL_ADDRESS],
    ]
):
    pass


class EmailVerifiedEventPayload(TypedDict):
    email_address: ReadOnly[str]


class EmailVerifiedEvent(
    EventCore[EmailVerifiedEventPayload, Literal[EventType.CONFIRM_EMAIL]]
):
    pass


class SubscriptionCreatedPayload(TypedDict):
    new_tier: ReadOnly[MarketingTier]
    plan: ReadOnly[SubscriptionTypeLiteral]
    period: ReadOnly[PaymentPeriod]
    category: ReadOnly[PricingCategories]
    timestamp: ReadOnly[str]


class SubscriptionCreatedEvent(
    EventCore[SubscriptionCreatedPayload, Literal[EventType.SUBSCRIPTION_CREATED]]
):
    pass


class SubscriptionDeletedPayload(TypedDict):
    manual_cancelation: ReadOnly[bool]


class SubscriptionDeletedEvent(
    EventCore[SubscriptionDeletedPayload, Literal[EventType.SUBSCRIPTION_DELETED]]
):
    pass


class UpdateUserSubscriptionPayload(TypedDict):
    contact_id: ReadOnly[int]
    marketing_tier: ReadOnly[MarketingTier]
    email_type: ReadOnly[MarketingEmailType]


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
    email_address: ReadOnly[str]
    marketing_opt_in: ReadOnly[bool]
    using_social: ReadOnly[bool]
    source: ReadOnly[str | None]
    medium: ReadOnly[str | None]
    campaign: ReadOnly[str | None]
    term: ReadOnly[str | None]
    language: ReadOnly[str | None]
    timezone: ReadOnly[str | None]
    screen_x: ReadOnly[int | None]
    screen_y: ReadOnly[int | None]
    pixel_ratio: ReadOnly[int | None]
    ip: ReadOnly[str]
    user_agent: ReadOnly[str | None]
    creation_timestamp: ReadOnly[str]


class SignUpCompletedEvent(
    EventCore[SignUpCompletedEventPayload, Literal[EventType.SIGN_UP_COMPLETED]]
):
    pass


class ConversionConsideredEventPayload(TypedDict):
    timestamp: ReadOnly[str]


class ConversionConsideredEvent(
    EventCore[
        ConversionConsideredEventPayload, Literal[EventType.CONVERSION_CONSIDERED]
    ]
):
    pass
