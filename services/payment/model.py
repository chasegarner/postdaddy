from decimal import Decimal
from typing import TypedDict, Union

from shared.config import SubscriptionTypeLiteral


class Price(TypedDict):
    amount: Union[int, Decimal]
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


class _UserFacingPricesBase(TypedDict, total=False):
    sale: Sale


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices
