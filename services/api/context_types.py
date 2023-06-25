from typing import TypedDict

from shared.reddit.authorization import RedditAccountInfo
from shared.settings import UserSettings
from shared.subscription import SubscriptionTerms
from shared.thirdparty.redgifs.authorizer import UserFacingRedgifAccountInfo


class _UserBase(TypedDict, total=False):
    admin: bool
    spoofer: bool
    spoofed: bool


class _MonthlyPostStats(TypedDict):
    scheduled: int
    failed: int


class _RedditAppContext(TypedDict):
    accounts: list[RedditAccountInfo]
    post_stats: _MonthlyPostStats


class _RedgifsAppContext(TypedDict):
    accounts: list[UserFacingRedgifAccountInfo]


class _AppContextBase(TypedDict, total=False):
    redgifs: _RedgifsAppContext


class _AppContext(_AppContextBase):
    reddit: _RedditAppContext


class _ChatInfo(TypedDict):
    token: str
    signature: str


class _User(_UserBase):
    email: str
    email_verified: bool
    name: str
    profile_picture: str
    chat: _ChatInfo
    settings: UserSettings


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


class _RenewalSubscriptionTerms(SubscriptionTerms):
    pass
    # price: Amount


class _Subscription(TypedDict):
    current: _CurrentSubscriptionTerms | None
    renewal: _RenewalSubscriptionTerms | None
    limits: _SubscriptionLimits


class _ApplicationContextResponseBase(TypedDict, total=False):
    flags: list[str]


class ApplicationContextResponse(_ApplicationContextResponseBase):
    user: _User
    context: _AppContext
    subscription: _Subscription
