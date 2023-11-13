from typing import Literal, TypedDict


class _LemonsqueezyResumeSubscriptionRequestAttributes(TypedDict):
    cancelled: Literal[False]


class _LemonsqueezyResumeSubscriptionRequestInner(TypedDict):
    type: Literal["subscriptions"]
    id: str
    attributes: _LemonsqueezyResumeSubscriptionRequestAttributes


class LemonsqueezyResumeSubscriptionRequest(TypedDict):
    data: _LemonsqueezyResumeSubscriptionRequestInner
