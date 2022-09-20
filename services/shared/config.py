from typing import Literal, TypedDict


class TierPriceIdLookupKeys(TypedDict):
    personal: str
    premium: str
    small_business: str
    enterprise: str


class PriceLookupKeys(TypedDict):
    monthly: TierPriceIdLookupKeys
    annual: TierPriceIdLookupKeys


class Sale(TypedDict):
    title: str
    description: str
    start_date: str
    end_date: str
    prices: PriceLookupKeys


class PricingModel(TypedDict):
    default_prices: PriceLookupKeys
    sales: list[Sale]
    sale_timezone: str


PaymentPeriod = Literal["monthly", "annual"]
SubscriptionTypeLiteral = Literal["personal", "premium", "small_business", "enterprise"]


class RootConfig(TypedDict):
    pricing: PricingModel
