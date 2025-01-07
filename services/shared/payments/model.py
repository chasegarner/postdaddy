from collections.abc import Mapping
from decimal import Decimal
from typing import NotRequired, ReadOnly, TypedDict

from shared.config import SubscriptionTypeLiteral


class Price(TypedDict):
    amount: ReadOnly[int | Decimal]
    currency: ReadOnly[str]


class Prices(TypedDict):
    monthly: ReadOnly[Mapping[SubscriptionTypeLiteral, Price]]
    annual: ReadOnly[Mapping[SubscriptionTypeLiteral, Price]]


class SaleDescription(TypedDict):
    title: ReadOnly[str]
    description: ReadOnly[str]


class Sale(TypedDict):
    info: ReadOnly[SaleDescription]
    prices: ReadOnly[Prices]


class UserFacingPrices(TypedDict):
    prices: ReadOnly[Prices]
    sale: NotRequired[Sale]  # Whitelisted
