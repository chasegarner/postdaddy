from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyPriceAttributesTiers(TypedDict):
    last_unit: ReadOnly[int | Literal["inf"]]
    unit_price: ReadOnly[int]
    fixed_fee: ReadOnly[int]


class _LemonsqueezyPriceAttributes(TypedDict):
    variant_id: ReadOnly[int]
    category: ReadOnly[Literal["one_time", "subscription", "lead_magnet", "pwyw"]]
    scheme: ReadOnly[Literal["standard", "package", "graduated", "volume"]]
    usage_aggregation: ReadOnly[
        Literal["sum", "last_during_period", "last_ever", "max"] | None
    ]
    unit_price: ReadOnly[int]
    package_size: ReadOnly[int]
    tiers: ReadOnly[list[_LemonsqueezyPriceAttributesTiers] | None]
    renewal_interval_unit: ReadOnly[Literal["day", "week", "month", "year"] | None]
    renewal_interval_quantity: ReadOnly[int | None]
    trial_interval_unit: ReadOnly[Literal["day", "week", "month", "year"] | None]
    trial_interval_quantity: ReadOnly[int | None]
    min_price: ReadOnly[int | None]
    suggested_price: ReadOnly[int | None]
    tax_code: ReadOnly[Literal["eservice", "ebook", "saas"]]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]


# TODO: Could also make object variants per "category". For example, "min_price" and "suggested_price" are None
# for all categories except "pwyw"
class LemonsqueezyPrice(TypedDict):
    type: ReadOnly[Literal["prices"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyPriceAttributes]


class _LemonsqueezyPriceRelationships(TypedDict):
    variant: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyPriceWithRelationships(LemonsqueezyPrice):
    relationships: ReadOnly[_LemonsqueezyPriceRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
