from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _OrderItem(TypedDict):
    id: int
    product_id: int
    variant_id: int
    product_name: str
    variant_name: str
    price: int
    created_at: str
    updated_at: str
    test_mode: bool


class _OrderUrls(TypedDict):
    receipt: str


class _LemonsqueezyOrderAttributes(TypedDict):
    store_id: int
    customer_id: int
    identifier: str
    order_number: int
    user_name: str
    user_email: str
    currency: str
    currency_rate: str
    subtotal: int
    discount_total: int
    tax: int
    total: int
    subtotal_usd: int
    discount_total_usd: int
    tax_usd: int
    total_usd: int
    tax_name: str | None
    tax_rate: str
    status: Literal["pending", "failed", "paid", "refunded"]
    status_formatted: str
    refunded: Literal[True] | None
    refunded_at: str | None
    subtotal_formatted: str
    discount_total_formatted: str
    tax_formatted: str
    total_formatted: str
    first_order_item: _OrderItem
    urls: _OrderUrls
    created_at: str
    updated_at: str
    test_mode: bool


class LemonsqueezyOrder(TypedDict):
    type: Literal["orders"]
    id: int
    attributes: _LemonsqueezyOrderAttributes


class _LemonsqueezyOrderRelationships(
    TypedDict(
        "_LemonsqueezyOrderRelationshipsHyphenatedAttributes",
        {
            "order-items": LemonsqueezyRelationshipLinksItem,
            "license-keys": LemonsqueezyRelationshipLinksItem,
            "discount-redemptions": LemonsqueezyRelationshipLinksItem,
        },
    ),
):
    store: LemonsqueezyRelationshipLinksItem
    customer: LemonsqueezyRelationshipLinksItem
    subscriptions: LemonsqueezyRelationshipLinksItem


class LemonsqueezyOrderWithRelationships(LemonsqueezyOrder):
    relationships: _LemonsqueezyOrderRelationships
    links: LemonsqueezySelfLinks
