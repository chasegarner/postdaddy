from typing import Literal, NotRequired, ReadOnly, TypedDict


class _LemonsqueezyUpdateSubscriptionRequestAttributesPauseOptions(TypedDict):
    mode: ReadOnly[Literal["free", "void"]]
    resumes_at: NotRequired[str]  # Whitelisted


class _LemonsqueezyUpdateSubscriptionRequestAttributes(TypedDict):
    variant_id: NotRequired[int]  # Whitelisted
    pause: NotRequired[
        _LemonsqueezyUpdateSubscriptionRequestAttributesPauseOptions | None
    ]
    billing_anchor: NotRequired[int | None]  # Whitelisted
    invoice_immediately: NotRequired[bool]  # Whitelisted
    disable_prorations: NotRequired[bool]  # Whitelisted
    cancelled: NotRequired[bool]  # Whitelisted


class _LemonsqueezyUpdateSubscriptionRequestInner(TypedDict):
    type: ReadOnly[Literal["subscriptions"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyUpdateSubscriptionRequestAttributes]


class LemonsqueezyUpdateSubscriptionRequest(TypedDict):
    data: ReadOnly[_LemonsqueezyUpdateSubscriptionRequestInner]


class _UnpauseOptions(TypedDict):
    type: ReadOnly[Literal["unpause"]]


class _PauseOptions(TypedDict):
    type: ReadOnly[Literal["pause"]]
    mode: ReadOnly[Literal["free", "void"]]
    resumes_at: ReadOnly[str | None]


PauseOptions = _PauseOptions | _UnpauseOptions
