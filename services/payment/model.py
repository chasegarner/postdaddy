from typing import TypedDict

from shared.config import SubscriptionTypeLiteral


class Prices(TypedDict):
    monthly: dict[SubscriptionTypeLiteral, int]
    annual: dict[SubscriptionTypeLiteral, int]


class SaleDescription(TypedDict):
    title: str
    description: str


class Sale(TypedDict):
    info: SaleDescription
    prices: Prices


class _UserFacingPricesBase(TypedDict, total=False):
    sale: Sale


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices
