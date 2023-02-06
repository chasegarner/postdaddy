from typing import Optional, TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import SubscriptionTerms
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
    storage_bytes: Optional[int]


class _CurrentSubscriptionTerms(SubscriptionTerms):
    billing_date: str
    end_date: str


class _RenewalSubscriptionTerms(SubscriptionTerms):
    pass
    # price: Amount


class _Subscription(TypedDict):
    current: _CurrentSubscriptionTerms
    renewal: Optional[_RenewalSubscriptionTerms]
    limits: _SubscriptionLimits


class ApplicationContextResponse(TypedDict):
    user: _User
    context: _AppContext
    subscription: _Subscription
