from typing import Literal, NotRequired, ReadOnly, TypedDict


class _LemonsqueezyUpdateCustomerRequestAttributes(TypedDict):
    name: ReadOnly[NotRequired[str]]
    email: ReadOnly[NotRequired[str]]
    city: ReadOnly[NotRequired[str]]
    region: ReadOnly[NotRequired[str]]
    country: ReadOnly[NotRequired[str]]
    status: ReadOnly[NotRequired[Literal["archived"]]]


class _LemonsqueezyUpdateCustomerRequestInner(TypedDict):
    type: ReadOnly[Literal["customers"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyUpdateCustomerRequestAttributes]


class LemonsqueezyUpdateCustomerRequest(TypedDict):
    data: ReadOnly[_LemonsqueezyUpdateCustomerRequestInner]
