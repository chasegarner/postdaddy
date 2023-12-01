from typing import Literal, NotRequired, TypedDict


class _LemonsqueezyUpdateSubscriptionRequestAttributesPauseOptions(TypedDict):
    mode: Literal["free", "void"]
    resumes_at: NotRequired[str]


class _LemonsqueezyUpdateSubscriptionRequestAttributes(TypedDict):
    variant_id: NotRequired[int]
    pause: NotRequired[
        _LemonsqueezyUpdateSubscriptionRequestAttributesPauseOptions | None
    ]
    billing_anchor: NotRequired[int | None]
    invoice_immediately: NotRequired[bool]
    disable_prorations: NotRequired[bool]
    cancelled: NotRequired[bool]


class _LemonsqueezyUpdateSubscriptionRequestInner(TypedDict):
    type: Literal["subscriptions"]
    id: str
    attributes: _LemonsqueezyUpdateSubscriptionRequestAttributes


class LemonsqueezyUpdateSubscriptionRequest(TypedDict):
    data: _LemonsqueezyUpdateSubscriptionRequestInner


class _UnpauseOptions(TypedDict):
    type: Literal["unpause"]


class _PauseOptions(TypedDict):
    type: Literal["pause"]
    mode: Literal["free", "void"]
    resumes_at: str | None


PauseOptions = _PauseOptions | _UnpauseOptions
