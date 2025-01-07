from typing import Literal, NotRequired, ReadOnly, TypedDict

# class _EmailRecipient(TypedDict):
#     email: str
#     name: NotRequired[str]


# class _BaseEmailModel(TypedDict):
#     recipient: _EmailRecipient
#     configuration_set_name: str


class ConfirmEmailAddressEmailModel(TypedDict):
    type: ReadOnly[Literal["confirm-email-address"]]
    confirmation_id: ReadOnly[str]


class ConfirmEmailAddressChangeEmailModel(TypedDict):
    type: ReadOnly[Literal["confirm-email-address-change"]]
    confirmation_id: ReadOnly[str]
    previous_email: ReadOnly[str]


class NotifyEmailAddressChangedEmailModel(TypedDict):
    type: ReadOnly[Literal["notify-email-address-changed"]]
    new_email: ReadOnly[str]


class PasswordResetEmailModel(TypedDict):
    type: ReadOnly[Literal["reset-password"]]
    confirmation_id: ReadOnly[str]


class ComplimentarySubscriptionOfferEmailModel(TypedDict):
    type: ReadOnly[Literal["complimentary-subscription"]]


class SubscriptionDowngradeFailedEmailModel(TypedDict):
    type: ReadOnly[Literal["subscription-downgrade-failed"]]


class SubscriptionDowngradeFallbackFailedEmailModel(TypedDict):
    type: ReadOnly[Literal["subscription-downgrade-fallback-failed"]]


class RedditAccountNonInteractivelyDeauthorizedOnPostAttemptEmailModel(TypedDict):
    type: ReadOnly[Literal["reddit-account-deauthorized-on-post-attempt"]]
    reddit_account_name: ReadOnly[str]
    post_title: ReadOnly[str]
    subreddit_name: ReadOnly[str]


class RedditAccountNonInteractivelyDeauthorizedOnPostDeletionAttemptEmailModel(
    TypedDict
):
    type: ReadOnly[Literal["reddit-account-deauthorized-on-deletion-attempt"]]
    reddit_account_name: ReadOnly[str]
    post_title: ReadOnly[str]
    subreddit_name: ReadOnly[str]


class RedditAccountNonInteractivelyDeauthorizedOnAnalyticsUpdateAttemptEmailModel(
    TypedDict
):
    type: ReadOnly[Literal["reddit-account-deauthorized-on-analytics-update-attempt"]]
    reddit_account_name: ReadOnly[str]
    post_title: ReadOnly[str]
    subreddit_name: ReadOnly[str]


EmailTemplate = (
    ConfirmEmailAddressEmailModel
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
    email: ReadOnly[str]
    name: NotRequired[str]  # Whitelisted


class EmailPayload(TypedDict):
    recipient: ReadOnly[_Recipient]
    configuration_set_name: ReadOnly[str]
    body: ReadOnly[EmailTemplate]
