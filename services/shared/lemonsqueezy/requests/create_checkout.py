from typing import Literal, NotRequired, ReadOnly, TypedDict


class _LemonsqueezyCreateCheckoutRequestProductOptions(TypedDict):
    name: ReadOnly[NotRequired[str]]
    description: ReadOnly[NotRequired[str]]
    media: ReadOnly[NotRequired[list[str]]]
    redirect_url: NotRequired[str]  # Whitelisted
    receipt_button_text: ReadOnly[NotRequired[str]]
    receipt_link_url: ReadOnly[NotRequired[str]]
    receipt_thank_you_note: ReadOnly[NotRequired[str]]
    enabled_variants: ReadOnly[NotRequired[list[int]]]


class _LemonsqueezyCreateCheckoutRequestCheckoutOptions(TypedDict):
    embed: ReadOnly[NotRequired[Literal[True]]]
    media: ReadOnly[NotRequired[Literal[False]]]
    logo: ReadOnly[NotRequired[Literal[False]]]
    desc: ReadOnly[NotRequired[Literal[False]]]
    discount: ReadOnly[NotRequired[Literal[False]]]
    dark: ReadOnly[NotRequired[Literal[True]]]
    subscription_preview: ReadOnly[NotRequired[Literal[False]]]
    button_color: ReadOnly[NotRequired[str]]


class _LemonsqueezyCreateCheckoutRequestCheckoutDataBillingAddress(TypedDict):
    country: ReadOnly[NotRequired[str]]
    zip: ReadOnly[NotRequired[str]]


class _LemonsqueezyCreateCheckoutRequestCheckoutDataVariantQuantities(TypedDict):
    variant_id: ReadOnly[int]
    quantity: ReadOnly[int]


class _LemonsqueezyCreateCheckoutRequestCheckoutData(TypedDict):
    email: NotRequired[str]  # Whitelisted
    name: ReadOnly[NotRequired[str]]
    billing_address: ReadOnly[
        NotRequired[_LemonsqueezyCreateCheckoutRequestCheckoutDataBillingAddress]
    ]
    tax_number: ReadOnly[NotRequired[str]]
    discount_code: ReadOnly[NotRequired[str]]
    custom: ReadOnly[NotRequired[dict[str, str]]]
    variant_quantities: ReadOnly[
        NotRequired[
            list[_LemonsqueezyCreateCheckoutRequestCheckoutDataVariantQuantities]
        ]
    ]


class _LemonsqueezyCreateCheckoutRequestAttributes(TypedDict):
    custom_price: ReadOnly[NotRequired[int]]
    # Technically NotRequired, but required for this use case
    product_options: ReadOnly[_LemonsqueezyCreateCheckoutRequestProductOptions]
    checkout_options: ReadOnly[
        NotRequired[_LemonsqueezyCreateCheckoutRequestCheckoutOptions]
    ]
    # Technically NotRequired, but required for this use case
    checkout_data: ReadOnly[_LemonsqueezyCreateCheckoutRequestCheckoutData]
    preview: ReadOnly[NotRequired[bool]]
    test_mode: ReadOnly[NotRequired[bool]]
    expires_at: ReadOnly[str | None]


class _LemonsqueezyCreateCheckoutRequestStoreRelationshipInner(TypedDict):
    type: ReadOnly[Literal["stores"]]
    id: ReadOnly[str]


class _LemonsqueezyCreateCheckoutRequestStoreRelationship(TypedDict):
    data: ReadOnly[_LemonsqueezyCreateCheckoutRequestStoreRelationshipInner]


class _LemonsqueezyCreateCheckoutRequestVariantRelationshipInner(TypedDict):
    type: ReadOnly[Literal["variants"]]
    id: ReadOnly[str]


class _LemonsqueezyCreateCheckoutRequestVariantRelationship(TypedDict):
    data: ReadOnly[_LemonsqueezyCreateCheckoutRequestVariantRelationshipInner]


class _LemonsqueezyCreateCheckoutRequestRelationships(TypedDict):
    store: ReadOnly[_LemonsqueezyCreateCheckoutRequestStoreRelationship]
    variant: ReadOnly[_LemonsqueezyCreateCheckoutRequestVariantRelationship]


class _LemonsqueezyCreateCheckoutRequestInner(TypedDict):
    type: ReadOnly[Literal["checkouts"]]
    attributes: ReadOnly[_LemonsqueezyCreateCheckoutRequestAttributes]
    relationships: ReadOnly[_LemonsqueezyCreateCheckoutRequestRelationships]


class LemonsqueezyCreateCheckoutRequest(TypedDict):
    data: ReadOnly[_LemonsqueezyCreateCheckoutRequestInner]
