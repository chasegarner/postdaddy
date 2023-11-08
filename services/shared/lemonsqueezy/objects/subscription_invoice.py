from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezySubscriptionInvoiceAttributesUrls(TypedDict):
    invoice_url: str | None


class _LemonsqueezySubscriptionInvoiceAttributes(TypedDict):
    store_id: int
    subscription_id: int
    customer_id: int
    user_name: str
    user_email: str
    billing_reason: Literal["initial", "renewal", "updated"]
    card_brand: Literal[
        "visa", "mastercard", "amex", "discover", "jcb", "diners", "unionpay", ""
    ]
    card_last_four: str
    currency: str
    currency_rate: str
    status: Literal["pending", "paid", "void", "refunded"]
    status_formatted: str
    refunded: bool
    refunded_at: str | None
    subtotal: int
    discount_total: int
    tax: int
    total: int
    subtotal_usd: int
    discount_total_usd: int
    tax_usd: int
    total_usd: int
    subtotal_formatted: str
    discount_total_formatted: str
    tax_formatted: str
    total_formatted: str
    urls: _LemonsqueezySubscriptionInvoiceAttributesUrls
    created_at: str
    updated_at: str
    test_mode: bool


class _LemonsqueezySubscriptionInvoiceRelationships(TypedDict):
    store: LemonsqueezyRelationshipLinksItem
    subscription: LemonsqueezyRelationshipLinksItem
    customer: LemonsqueezyRelationshipLinksItem


class LemonsqueezySubscriptionInvoice(TypedDict):
    type: Literal["subscription-invoices"]
    id: str
    attributes: _LemonsqueezySubscriptionInvoiceAttributes
    relationships: _LemonsqueezySubscriptionInvoiceRelationships
    links: LemonsqueezySelfLinks
