from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType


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
