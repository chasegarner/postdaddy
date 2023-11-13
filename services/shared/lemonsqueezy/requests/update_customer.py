from typing import Literal, NotRequired, TypedDict


class _LemonsqueezyUpdateCustomerRequestAttributes(TypedDict):
    name: NotRequired[str]
    email: NotRequired[str]
    city: NotRequired[str]
    region: NotRequired[str]
    country: NotRequired[str]
    status: NotRequired[Literal["archived"]]


class _LemonsqueezyUpdateCustomerRequestInner(TypedDict):
    type: Literal["customers"]
    id: str
    attributes: _LemonsqueezyUpdateCustomerRequestAttributes


class LemonsqueezyUpdateCustomerRequest(TypedDict):
    data: _LemonsqueezyUpdateCustomerRequestInner
