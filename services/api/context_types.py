from typing import Literal, NotRequired, TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import ExternalSubscriptionStatus, SubscriptionTerms
from shared.thirdparty.redgifs.authorizer import UserFacingRedgifAccountInfo
from shared.tiktok.authorizer import UserFacingTikTokAccountInfo


class _MonthlyPostStats(TypedDict):
    scheduled: int
    failed: int


class _RedditAppContext(TypedDict):
    accounts: list[RedditAccountInfo]
    post_stats: _MonthlyPostStats


class _RedgifsAppContext(TypedDict):
    accounts: list[UserFacingRedgifAccountInfo]


class _TikTokAppContext(TypedDict):
    accounts: list[UserFacingTikTokAccountInfo]


class _AppContext(TypedDict):
    reddit: _RedditAppContext
    redgifs: NotRequired[_RedgifsAppContext]
    tiktok: NotRequired[_TikTokAppContext]


class _ChatInfo(TypedDict):
    token: str
    signature: str


class _MarketingEmailSubscriptions(TypedDict):
    product_updates: bool
    product_offers: bool
    product_feedback: bool


class _User(TypedDict):
    email: str
    email_verified: bool
    name: str
    profile_picture: str
    emails: _MarketingEmailSubscriptions
    chat: _ChatInfo
    settings: UserSettings
    admin: NotRequired[bool]
    spoofer: NotRequired[bool]
    spoofed: NotRequired[bool]


class _RedditSubscriptionLimits(TypedDict):
    accounts: int | None
    posts: int | None


class _RedgifsSubscriptionLimits(TypedDict):
    accounts: int | None


class _SubscriptionLimits(TypedDict):
    reddit: _RedditSubscriptionLimits
    redgifs: _RedgifsSubscriptionLimits
    storage_bytes: int | None


class _CurrentSubscriptionTerms(SubscriptionTerms):
    billing_date: str
    end_date: str
    capped: bool
    status: ExternalSubscriptionStatus
    comp: NotRequired[Literal[True]]


class _RenewalSubscriptionTerms(SubscriptionTerms):
    pass
    # price: Amount


class _UsagePeriod(TypedDict):
    start: str
    end: str


class _Subscription(TypedDict):
    current: _CurrentSubscriptionTerms | None
    renewal: _RenewalSubscriptionTerms | None
    limits: _SubscriptionLimits
    usage_period: _UsagePeriod
    comp: NotRequired[Literal[True]]


class _Features(TypedDict):
    email_marketing: bool


AlertFlag = Literal["TOO_MANY_SOCIAL_ACCOUNTS"]


class ApplicationContextResponse(TypedDict):
    user: _User
    context: _AppContext
    subscription: _Subscription
    flags: NotRequired[list[str]]
    experiments: NotRequired[list[str]]
    features: _Features
