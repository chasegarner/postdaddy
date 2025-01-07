from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezySubscriptionInvoiceAttributesUrls(TypedDict):
    invoice_url: ReadOnly[str | None]


class _LemonsqueezySubscriptionInvoiceAttributes(TypedDict):
    store_id: ReadOnly[int]
    subscription_id: ReadOnly[int]
    customer_id: ReadOnly[int]
    user_name: ReadOnly[str]
    user_email: ReadOnly[str]
    billing_reason: ReadOnly[Literal["initial", "renewal", "updated"]]
    card_brand: ReadOnly[
        Literal[
            "visa", "mastercard", "amex", "discover", "jcb", "diners", "unionpay", ""
        ]
    ]
    card_last_four: ReadOnly[str]
    currency: ReadOnly[str]
    currency_rate: ReadOnly[str]
    status: ReadOnly[Literal["pending", "paid", "void", "refunded"]]
    status_formatted: ReadOnly[str]
    refunded: ReadOnly[bool]
    refunded_at: ReadOnly[str | None]
    subtotal: ReadOnly[int]
    discount_total: ReadOnly[int]
    tax: ReadOnly[int]
    total: ReadOnly[int]
    subtotal_usd: ReadOnly[int]
    discount_total_usd: ReadOnly[int]
    tax_usd: ReadOnly[int]
    total_usd: ReadOnly[int]
    subtotal_formatted: ReadOnly[str]
    discount_total_formatted: ReadOnly[str]
    tax_formatted: ReadOnly[str]
    total_formatted: ReadOnly[str]
    urls: ReadOnly[_LemonsqueezySubscriptionInvoiceAttributesUrls]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class _LemonsqueezySubscriptionInvoiceRelationships(TypedDict):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    subscription: ReadOnly[LemonsqueezyRelationshipLinksItem]
    customer: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezySubscriptionInvoice(TypedDict):
    type: ReadOnly[Literal["subscription-invoices"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezySubscriptionInvoiceAttributes]
    relationships: ReadOnly[_LemonsqueezySubscriptionInvoiceRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
