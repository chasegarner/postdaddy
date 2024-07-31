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


class RedditAccountNonInteractivelyDeauthorizedOnPostAttemptEmailModel(TypedDict):
    type: Literal["reddit-account-deauthorized-on-post-attempt"]
    reddit_account_name: str
    post_title: str
    subreddit_name: str


class RedditAccountNonInteractivelyDeauthorizedOnPostDeletionAttemptEmailModel(
    TypedDict
):
    type: Literal["reddit-account-deauthorized-on-deletion-attempt"]
    reddit_account_name: str
    post_title: str
    subreddit_name: str


class RedditAccountNonInteractivelyDeauthorizedOnAnalyticsUpdateAttemptEmailModel(
    TypedDict
):
    type: Literal["reddit-account-deauthorized-on-analytics-update-attempt"]
    reddit_account_name: str
    post_title: str
    subreddit_name: str


class _NumericalLimit(TypedDict):
    old: int
    new: int


class AccountLimitsChangedEmailModel(TypedDict):
    type: Literal["account-limits-changed"]
    account_limit: NotRequired[_NumericalLimit]
    post_limit: NotRequired[_NumericalLimit]


EmailTemplate = (
    AccountLimitsChangedEmailModel
    | ConfirmEmailAddressEmailModel
    | ConfirmEmailAddressChangeEmailModel
    | NotifyEmailAddressChangedEmailModel
    | PasswordResetEmailModel
    | ComplimentarySubscriptionOfferEmailModel
    | SubscriptionDowngradeFailedEmailModel
    | SubscriptionDowngradeFallbackFailedEmailModel
    | RedditAccountNonInteractivelyDeauthorizedOnPostAttemptEmailModel
    | RedditAccountNonInteractivelyDeauthorizedOnPostDeletionAttemptEmailModel
    | RedditAccountNonInteractivelyDeauthorizedOnAnalyticsUpdateAttemptEmailModel
)


class _Recipient(TypedDict):
    email: str
    name: NotRequired[str]


class EmailPayload(TypedDict):
    recipient: _Recipient
    configuration_set_name: str
    body: EmailTemplate
