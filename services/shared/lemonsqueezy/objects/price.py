from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyPriceAttributesTiers(TypedDict):
    last_unit: int | Literal["inf"]
    unit_price: int
    fixed_fee: int


class _LemonsqueezyPriceAttributes(TypedDict):
    variant_id: int
    category: Literal["one_time", "subscription", "lead_magnet", "pwyw"]
    scheme: Literal["standard", "package", "graduated", "volume"]
    usage_aggregation: Literal["sum", "last_during_period", "last_ever", "max"] | None
    unit_price: int
    package_size: int
    tiers: list[_LemonsqueezyPriceAttributesTiers] | None
    renewal_interval_unit: Literal["day", "week", "month", "year"] | None
    renewal_interval_quantity: int | None
    trial_interval_unit: Literal["day", "week", "month", "year"] | None
    trial_interval_quantity: int | None
    min_price: int | None
    suggested_price: int | None
    tax_code: Literal["eservice", "ebook", "saas"]
    created_at: str
    updated_at: str


# TODO: Could also make object variants per "category". For example, "min_price" and "suggested_price" are None
# for all categories except "pwyw"
class LemonsqueezyPrice(TypedDict):
    type: Literal["prices"]
    id: str
    attributes: _LemonsqueezyPriceAttributes


class _LemonsqueezyPriceRelationships(TypedDict):
    variant: LemonsqueezyRelationshipLinksItem


class LemonsqueezyPriceWithRelationships(LemonsqueezyPrice):
    relationships: _LemonsqueezyPriceRelationships
    links: LemonsqueezySelfLinks
