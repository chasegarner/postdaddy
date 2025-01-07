from typing import Literal, NotRequired, ReadOnly, TypedDict


class _LemonsqueezyUpdateCustomerRequestAttributes(TypedDict):
    name: NotRequired[str]  # Whitelisted
    email: NotRequired[str]  # Whitelisted
    city: NotRequired[str]  # Whitelisted
    region: NotRequired[str]  # Whitelisted
    country: NotRequired[str]  # Whitelisted
    status: NotRequired[Literal["archived"]]  # Whitelisted


class _LemonsqueezyUpdateCustomerRequestInner(TypedDict):
    type: ReadOnly[Literal["customers"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyUpdateCustomerRequestAttributes]


class LemonsqueezyUpdateCustomerRequest(TypedDict):
    data: ReadOnly[_LemonsqueezyUpdateCustomerRequestInner]
