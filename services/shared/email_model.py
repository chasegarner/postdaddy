from typing import Literal, NotRequired, TypedDict

# class _EmailRecipient(TypedDict):
#     email: str
#     name: NotRequired[str]


# class _BaseEmailModel(TypedDict):
#     recipient: _EmailRecipient
#     configuration_set_name: str


class ConfirmEmailAddressEmailModel(TypedDict):
    type: Literal["confirm-email-address"]
    confirmation_id: str


class ConfirmEmailAddressChangeEmailModel(TypedDict):
    type: Literal["confirm-email-address-change"]
    confirmation_id: str
    previous_email: str


class NotifyEmailAddressChangedEmailModel(TypedDict):
    type: Literal["notify-email-address-changed"]
    new_email: str


class PasswordResetEmailModel(TypedDict):
    type: Literal["reset-password"]
    confirmation_id: str


class ComplimentarySubscriptionOfferEmailModel(TypedDict):
    type: Literal["complimentary-subscription"]


class SubscriptionDowngradeFailedEmailModel(TypedDict):
    type: Literal["subscription-downgrade-failed"]


class SubscriptionDowngradeFallbackFailedEmailModel(TypedDict):
    type: Literal["subscription-downgrade-fallback-failed"]


EmailTemplate = (
    ConfirmEmailAddressEmailModel
    | ConfirmEmailAddressChangeEmailModel
    | NotifyEmailAddressChangedEmailModel
    | PasswordResetEmailModel
    | ComplimentarySubscriptionOfferEmailModel
    | SubscriptionDowngradeFailedEmailModel
    | SubscriptionDowngradeFallbackFailedEmailModel
)


class _Recipient(TypedDict):
    email: str
    name: NotRequired[str]


class EmailPayload(TypedDict):
    recipient: _Recipient
    configuration_set_name: str
    body: EmailTemplate
