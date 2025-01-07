from typing import Literal, NotRequired, ReadOnly, TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import ExternalSubscriptionStatus, SubscriptionTerms
from shared.thirdparty.redgifs.authorizer import UserFacingRedgifAccountInfo
from shared.tiktok.authorizer import UserFacingTikTokAccountInfo


class _MonthlyPostStats(TypedDict):
    scheduled: ReadOnly[int]
    failed: ReadOnly[int]


class _RedditAppContext(TypedDict):
    accounts: ReadOnly[list[RedditAccountInfo]]
    post_stats: ReadOnly[_MonthlyPostStats]


class _RedgifsAppContext(TypedDict):
    accounts: ReadOnly[list[UserFacingRedgifAccountInfo]]


class _TikTokAppContext(TypedDict):
    accounts: ReadOnly[list[UserFacingTikTokAccountInfo]]


class _AppContext(TypedDict):
    reddit: ReadOnly[_RedditAppContext]
    redgifs: NotRequired[_RedgifsAppContext]  # Whitelisted
    tiktok: NotRequired[_TikTokAppContext]  # Whitelisted


class _ChatInfo(TypedDict):
    token: ReadOnly[str]
    signature: ReadOnly[str]


class _MarketingEmailSubscriptions(TypedDict):
    product_updates: ReadOnly[bool]
    product_offers: ReadOnly[bool]
    product_feedback: ReadOnly[bool]


class _User(TypedDict):
    email: ReadOnly[str]
    email_verified: ReadOnly[bool]
    name: ReadOnly[str]
    profile_picture: ReadOnly[str]
    emails: ReadOnly[_MarketingEmailSubscriptions]
    chat: ReadOnly[_ChatInfo]
    settings: ReadOnly[UserSettings]
    admin: NotRequired[bool]  # Whitelisted
    spoofer: NotRequired[bool]  # Whitelisted
    spoofed: NotRequired[bool]  # Whitelisted


class _RedditSubscriptionLimits(TypedDict):
    accounts: ReadOnly[int | None]
    posts: ReadOnly[int | None]


class _RedgifsSubscriptionLimits(TypedDict):
    accounts: ReadOnly[int | None]


class _SubscriptionLimits(TypedDict):
    reddit: ReadOnly[_RedditSubscriptionLimits]
    redgifs: ReadOnly[_RedgifsSubscriptionLimits]
    storage_bytes: ReadOnly[int | None]


class _CurrentSubscriptionTerms(SubscriptionTerms):
    billing_date: ReadOnly[str]
    end_date: ReadOnly[str]
    capped: ReadOnly[bool]
    status: ReadOnly[ExternalSubscriptionStatus]
    comp: NotRequired[Literal[True]]  # Whitelisted


class _RenewalSubscriptionTerms(SubscriptionTerms):
    pass
    # price: Amount


class _UsagePeriod(TypedDict):
    start: ReadOnly[str]
    end: ReadOnly[str]


class _Subscription(TypedDict):
    current: _CurrentSubscriptionTerms | None  # Whitelisted due to complicated logic
    renewal: ReadOnly[_RenewalSubscriptionTerms | None]
    limits: ReadOnly[_SubscriptionLimits]
    usage_period: ReadOnly[_UsagePeriod]
    comp: NotRequired[Literal[True]]  # Whitelisted


class _Features(TypedDict):
    email_marketing: ReadOnly[bool]


class ApplicationContextResponse(TypedDict):
    user: ReadOnly[_User]
    context: ReadOnly[_AppContext]
    subscription: ReadOnly[_Subscription]
    flags: NotRequired[list[str]]  # Whitelisted
    experiments: NotRequired[list[str]]  # Whitelisted
    features: ReadOnly[_Features]
