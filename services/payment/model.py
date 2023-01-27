from typing import TypedDict


class Prices(TypedDict):
    monthly: dict[str, int]
    annual: dict[str, int]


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
