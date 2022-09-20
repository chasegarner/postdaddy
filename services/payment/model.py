from typing import TypedDict


class PricesPerTier(TypedDict):
    personal: int
    premium: int
    small_business: int
    enterprise: int


class Prices(TypedDict):
    monthly: PricesPerTier
    annual: PricesPerTier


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
