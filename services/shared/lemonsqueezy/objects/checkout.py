from typing import Literal, NotRequired, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyCheckoutAttributesProductOptions:
    name: str
    description: str
    media: list[str]
    redirect_url: str
    receipt_button_text: str
    receipt_link_url: str
    receipt_thank_you_note: str
    enabled_variants: list[int]


class _LemonsqueezyCheckoutAttributesCheckoutOptions(TypedDict):
    embed: bool
    media: bool
    logo: bool
    desc: bool
    discount: bool
    dark: bool
    subscription_preview: bool
    button_color: str


class _LemonsqueezyCheckoutAttributesCheckoutDataBillingAddress(TypedDict):
    country: str
    zip: str


class _LemonsqueezyCheckoutAttributesCheckoutDataVariantQuantities(TypedDict):
    variant_id: int
    quantity: int


class _LemonsqueezyCheckoutAttributesCheckoutData(TypedDict):
    email: str
    name: str
    billing_address: _LemonsqueezyCheckoutAttributesCheckoutDataBillingAddress
    tax_number: str
    discount_code: str
    custom: NotRequired[dict[str, str]]
    variant_quantities: list[
        _LemonsqueezyCheckoutAttributesCheckoutDataVariantQuantities
    ]


class _LemonsqueezyCheckoutAttributesPreview(TypedDict):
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
    subtotal_formatted: str
    discount_total_formatted: str
    tax_formatted: str
    total_formatted: str


class _LemonsqueezyCheckoutAttributes(TypedDict):
    store_id: int
    variant_id: int
    custom_price: int | None
    product_options: _LemonsqueezyCheckoutAttributesProductOptions
    checkout_options: _LemonsqueezyCheckoutAttributesCheckoutOptions
    checkout_data: _LemonsqueezyCheckoutAttributesCheckoutData
    preview: NotRequired[_LemonsqueezyCheckoutAttributesPreview]
    expires_at: str | None
    created_at: str
    updated_at: str
    test_mode: bool
    url: str


class LemonsqueezyCheckout(TypedDict):
    type: Literal["checkouts"]
    id: str
    attributes: _LemonsqueezyCheckoutAttributes


class _LemonsqueezyCheckoutRelationships(TypedDict):
    store: LemonsqueezyRelationshipLinksItem
    variant: LemonsqueezyRelationshipLinksItem


class LemonsqueezyCheckoutWithRelationships(LemonsqueezyCheckout):
    relationships: _LemonsqueezyCheckoutRelationships
    links: LemonsqueezySelfLinks
