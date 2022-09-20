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


class _UserFacingPricesBase(TypedDict, total=False):
    sale_info: SaleDescription


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices
