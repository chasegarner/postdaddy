from decimal import Decimal
from typing import NotRequired, TypedDict

from shared.config import SubscriptionTypeLiteral


class Price(TypedDict):
    amount: int | Decimal
    currency: str


class Prices(TypedDict):
    monthly: dict[SubscriptionTypeLiteral, Price]
    annual: dict[SubscriptionTypeLiteral, Price]


class SaleDescription(TypedDict):
    title: str
    description: str


class Sale(TypedDict):
    info: SaleDescription
    prices: Prices


class UserFacingPrices(TypedDict):
    prices: Prices
    sale: NotRequired[Sale]
