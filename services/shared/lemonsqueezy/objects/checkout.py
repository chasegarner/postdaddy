from typing import Literal, NotRequired, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyCheckoutAttributesProductOptions(TypedDict):
    name: ReadOnly[str]
    description: ReadOnly[str]
    media: ReadOnly[list[str]]
    redirect_url: ReadOnly[str]
    receipt_button_text: ReadOnly[str]
    receipt_link_url: ReadOnly[str]
    receipt_thank_you_note: ReadOnly[str]
    enabled_variants: ReadOnly[list[int]]


class _LemonsqueezyCheckoutAttributesCheckoutOptions(TypedDict):
    embed: ReadOnly[bool]
    media: ReadOnly[bool]
    logo: ReadOnly[bool]
    desc: ReadOnly[bool]
    discount: ReadOnly[bool]
    dark: ReadOnly[bool]
    subscription_preview: ReadOnly[bool]
    button_color: ReadOnly[str]


class _LemonsqueezyCheckoutAttributesCheckoutDataBillingAddress(TypedDict):
    country: ReadOnly[str]
    zip: ReadOnly[str]


class _LemonsqueezyCheckoutAttributesCheckoutDataVariantQuantities(TypedDict):
    variant_id: ReadOnly[int]
    quantity: ReadOnly[int]


class _LemonsqueezyCheckoutAttributesCheckoutData(TypedDict):
    email: ReadOnly[str]
    name: ReadOnly[str]
    billing_address: ReadOnly[_LemonsqueezyCheckoutAttributesCheckoutDataBillingAddress]
    tax_number: ReadOnly[str]
    discount_code: ReadOnly[str]
    custom: ReadOnly[NotRequired[dict[str, str]]]
    variant_quantities: ReadOnly[
        list[_LemonsqueezyCheckoutAttributesCheckoutDataVariantQuantities]
    ]


class _LemonsqueezyCheckoutAttributesPreview(TypedDict):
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
    subtotal_formatted: ReadOnly[str]
    discount_total_formatted: ReadOnly[str]
    tax_formatted: ReadOnly[str]
    total_formatted: ReadOnly[str]


class _LemonsqueezyCheckoutAttributes(TypedDict):
    store_id: ReadOnly[int]
    variant_id: ReadOnly[int]
    custom_price: ReadOnly[int | None]
    product_options: ReadOnly[_LemonsqueezyCheckoutAttributesProductOptions]
    checkout_options: ReadOnly[_LemonsqueezyCheckoutAttributesCheckoutOptions]
    checkout_data: ReadOnly[_LemonsqueezyCheckoutAttributesCheckoutData]
    preview: ReadOnly[NotRequired[_LemonsqueezyCheckoutAttributesPreview]]
    expires_at: ReadOnly[str | None]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]
    url: ReadOnly[str]


class LemonsqueezyCheckout(TypedDict):
    type: ReadOnly[Literal["checkouts"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezyCheckoutAttributes]


class _LemonsqueezyCheckoutRelationships(TypedDict):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    variant: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyCheckoutWithRelationships(LemonsqueezyCheckout):
    relationships: ReadOnly[_LemonsqueezyCheckoutRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
