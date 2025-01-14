from typing import Literal, NotRequired, TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import ExternalSubscriptionStatus, SubscriptionTerms
from shared.thirdparty.redgifs.authorizer import UserFacingRedgifAccountInfo
from shared.tiktok.authorizer import UserFacingTikTokAccountInfo


class _MonthlyPostStats(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    scheduled: int
    failed: int


class _RedditAppContext(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    accounts: list[RedditAccountInfo]
    post_stats: _MonthlyPostStats


class _RedgifsAppContext(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    accounts: list[UserFacingRedgifAccountInfo]


class _TikTokAppContext(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    accounts: list[UserFacingTikTokAccountInfo]


class _AppContext(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    reddit: _RedditAppContext
    redgifs: NotRequired[_RedgifsAppContext]  # Whitelisted
    tiktok: NotRequired[_TikTokAppContext]  # Whitelisted


class _ChatInfo(TypedDict):
    token: str
    signature: str


class _MarketingEmailSubscriptions(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    product_updates: bool
    product_offers: bool
    product_feedback: bool


class _User(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    email: str
    email_verified: bool
    name: str
    profile_picture: str
    emails: _MarketingEmailSubscriptions
    chat: _ChatInfo
    settings: UserSettings
    admin: NotRequired[bool]  # Whitelisted
    spoofer: NotRequired[bool]  # Whitelisted
    spoofed: NotRequired[bool]  # Whitelisted


class _RedditSubscriptionLimits(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    accounts: int | None
    posts: int | None


class _RedgifsSubscriptionLimits(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    accounts: int | None


class _SubscriptionLimits(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    reddit: _RedditSubscriptionLimits
    redgifs: _RedgifsSubscriptionLimits
    storage_bytes: int | None


class _CurrentSubscriptionTerms(SubscriptionTerms):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    billing_date: str
    end_date: str
    capped: bool
    status: ExternalSubscriptionStatus
    comp: NotRequired[Literal[True]]  # Whitelisted


class _RenewalSubscriptionTerms(SubscriptionTerms):
    pass
    # price: Amount


class _UsagePeriod(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    start: str
    end: str


class _Subscription(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    current: _CurrentSubscriptionTerms | None  # Whitelisted due to complicated logic
    renewal: _RenewalSubscriptionTerms | None
    limits: _SubscriptionLimits
    usage_period: _UsagePeriod
    comp: NotRequired[Literal[True]]  # Whitelisted


class _Features(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    email_marketing: bool


class ApplicationContext(TypedDict):
    user: _User
    context: _AppContext
    subscription: _Subscription
    flags: NotRequired[list[str]]  # Whitelisted
    experiments: NotRequired[list[str]]  # Whitelisted
    features: _Features
