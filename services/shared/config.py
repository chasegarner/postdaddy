from typing import Literal, TypedDict


class TierPriceIdLookupKeys(TypedDict):
    personal: str
    premium: str
    small_business: str
    enterprise: str


class PriceLookupKeys(TypedDict):
    monthly: TierPriceIdLookupKeys
    annual: TierPriceIdLookupKeys


class PricesPerTier(TypedDict):
    personal: int
    premium: int
    small_business: int
    enterprise: int


class Prices(TypedDict):
    monthly: PricesPerTier
    annual: PricesPerTier


class _SaleBase(TypedDict):
    title: str
    description: str


class Sale(_SaleBase):
    start_date: str
    end_date: str
    prices: PriceLookupKeys


class PricingModel(TypedDict):
    default_prices: PriceLookupKeys
    sales: list[Sale]
    sale_timezone: str


class _UserFacingPricesBase(TypedDict, total=False):
    sale_info: _SaleBase


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices


class IntermediatePriceInfo(_UserFacingPricesBase):
    price_ids: PriceLookupKeys


PaymentPeriod = Literal["monthly", "annual"]
SubscriptionTypeLiteral = Literal["personal", "premium", "small_business", "enterprise"]


class RootConfig(TypedDict):
    pricing: PricingModel
