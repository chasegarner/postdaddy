from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _OrderItem(TypedDict):
    id: ReadOnly[int]
    product_id: ReadOnly[int]
    variant_id: ReadOnly[int]
    product_name: ReadOnly[str]
    variant_name: ReadOnly[str]
    price: ReadOnly[int]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class _OrderUrls(TypedDict):
    receipt: ReadOnly[str]


class _LemonsqueezyOrderAttributes(TypedDict):
    store_id: ReadOnly[int]
    customer_id: ReadOnly[int]
    identifier: ReadOnly[str]
    order_number: ReadOnly[int]
    user_name: ReadOnly[str]
    user_email: ReadOnly[str]
    currency: ReadOnly[str]
    currency_rate: ReadOnly[str]
    subtotal: ReadOnly[int]
    discount_total: ReadOnly[int]
    tax: ReadOnly[int]
    total: ReadOnly[int]
    subtotal_usd: ReadOnly[int]
    discount_total_usd: ReadOnly[int]
    tax_usd: ReadOnly[int]
    total_usd: ReadOnly[int]
    tax_name: ReadOnly[str | None]
    tax_rate: ReadOnly[str]
    status: ReadOnly[Literal["pending", "failed", "paid", "refunded"]]
    status_formatted: ReadOnly[str]
    refunded: ReadOnly[Literal[True] | None]
    refunded_at: ReadOnly[str | None]
    subtotal_formatted: ReadOnly[str]
    discount_total_formatted: ReadOnly[str]
    tax_formatted: ReadOnly[str]
    total_formatted: ReadOnly[str]
    first_order_item: ReadOnly[_OrderItem]
    urls: ReadOnly[_OrderUrls]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class LemonsqueezyOrder(TypedDict):
    type: ReadOnly[Literal["orders"]]
    id: ReadOnly[int]
    attributes: ReadOnly[_LemonsqueezyOrderAttributes]


class _LemonsqueezyOrderRelationships(
    TypedDict(
        "_LemonsqueezyOrderRelationshipsHyphenatedAttributes",
        {
            "order-items": ReadOnly[LemonsqueezyRelationshipLinksItem],
            "license-keys": ReadOnly[LemonsqueezyRelationshipLinksItem],
            "discount-redemptions": ReadOnly[LemonsqueezyRelationshipLinksItem],
        },
    ),
):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    customer: ReadOnly[LemonsqueezyRelationshipLinksItem]
    subscriptions: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyOrderWithRelationships(LemonsqueezyOrder):
    relationships: ReadOnly[_LemonsqueezyOrderRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
