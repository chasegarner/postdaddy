from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyProductAttributes(TypedDict):
    store_id: int
    name: str
    slug: str
    description: str
    status: Literal["draft", "published"]
    status_formatted: str
    thumb_url: str
    large_thumb_url: str
    price: int
    price_formatted: str
    from_price: int | None
    to_price: int | None
    pay_what_you_want: bool
    buy_now_url: str
    created_at: str
    updated_at: str
    test_mode: bool


class LemonsqueezyProduct(TypedDict):
    type: Literal["products"]
    id: str
    attributes: _LemonsqueezyProductAttributes


class _LemonsqueezyProductRelationships(TypedDict):
    store: LemonsqueezyRelationshipLinksItem
    variants: LemonsqueezyRelationshipLinksItem


class LemonsqueezyProductWithRelationships(LemonsqueezyProduct):
    relationships: _LemonsqueezyProductRelationships
    links: LemonsqueezySelfLinks
