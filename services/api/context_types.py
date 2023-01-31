from typing import Optional, TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import Amount, SubscriptionPeriod, SubscriptionPlan
from shared.usage import FileQuotaInfo


class _UserBase(TypedDict, total=False):
    spoofer: bool
    spoofed: bool


class _MonthlyPostStats(TypedDict):
    scheduled: int
    failed: Optional[str]


class _RedditAppContext(TypedDict):
    accounts: list[RedditAccountInfo]
    post_stats: _MonthlyPostStats


class _AppContext(TypedDict):
    reddit: _RedditAppContext
    file_stats: FileQuotaInfo


class _User(_UserBase):
    email: str
    email_verified: bool
    name: str
    profile_picture: str
    settings: UserSettings


class _RedditSubscriptionLimits(TypedDict):
    accounts: Optional[int]
    posts: Optional[int]


class _SubscriptionLimits(TypedDict):
    reddit: _RedditSubscriptionLimits


class _SubscriptionBase(TypedDict, total=False):
    pricing_tier: str


class _Subscription(_SubscriptionBase):
    plan_type: SubscriptionPlan
    canceled: bool
    next_renew_date: str
    current_price: Amount
    period: SubscriptionPeriod
    limits: _SubscriptionLimits


class ApplicationContextResponse(TypedDict):
    user: _User
    context: _AppContext
    subscription: _Subscription
