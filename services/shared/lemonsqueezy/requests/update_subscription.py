from typing import Literal, NotRequired, TypedDict


class _LemonsqueezyUpdateSubscriptionRequestAttributes(TypedDict):
    variant_id: NotRequired[int]
    billing_anchor: NotRequired[int | None]
    invoice_immediately: NotRequired[bool]
    disable_prorations: NotRequired[bool]


class _LemonsqueezyUpdateSubscriptionRequestInner(TypedDict):
    type: Literal["subscriptions"]
    id: str
    attributes: _LemonsqueezyUpdateSubscriptionRequestAttributes


class LemonsqueezyUpdateSubscriptionRequest(TypedDict):
    data: _LemonsqueezyUpdateSubscriptionRequestInner
