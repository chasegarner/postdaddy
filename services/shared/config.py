from typing import Literal, TypedDict


class TierPriceLookupKeys(TypedDict):
    personal: str
    premium: str
    small_business: str
    enterprise: str


class Prices(TypedDict):
    monthly: TierPriceLookupKeys
    annual: TierPriceLookupKeys


class _SaleBase(TypedDict):
    title: str
    description: str


class Sale(_SaleBase):
    start_date: str
    end_date: str
    prices: Prices


class PricingModel(TypedDict):
    default_prices: Prices
    sales: list[Sale]
    sale_timezone: str


class _UserFacingPricesBase(TypedDict, total=False):
    sale_info: _SaleBase


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices


PaymentPeriod = Literal["monthly", "annual"]
SubscriptionTypeLiteral = Literal["personal", "premium", "small_business", "enterprise"]


class RootConfig(TypedDict):
    pricing: PricingModel
