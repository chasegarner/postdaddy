from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyProductAttributes(TypedDict):
    store_id: ReadOnly[int]
    name: ReadOnly[str]
    slug: ReadOnly[str]
    description: ReadOnly[str]
    status: ReadOnly[Literal["draft", "published"]]
    status_formatted: ReadOnly[str]
    thumb_url: ReadOnly[str]
    large_thumb_url: ReadOnly[str]
    price: ReadOnly[int]
    price_formatted: ReadOnly[str]
    from_price: ReadOnly[int | None]
    to_price: ReadOnly[int | None]
    pay_what_you_want: ReadOnly[bool]
    buy_now_url: ReadOnly[str]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class LemonsqueezyProduct(TypedDict):
    type: ReadOnly[Literal["products"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyProductAttributes]


class _LemonsqueezyProductRelationships(TypedDict):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    variants: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyProductWithRelationships(LemonsqueezyProduct):
    relationships: ReadOnly[_LemonsqueezyProductRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
