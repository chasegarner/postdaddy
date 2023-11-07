from typing import Literal, NotRequired, TypedDict


class _LemonsqueezyCreateCheckoutRequestProductOptions(TypedDict):
    name: NotRequired[str]
    description: NotRequired[str]
    media: NotRequired[list[str]]
    redirect_url: NotRequired[str]
    receipt_button_text: NotRequired[str]
    receipt_link_url: NotRequired[str]
    receipt_thank_you_note: NotRequired[str]
    enabled_variants: NotRequired[list[int]]


class _LemonsqueezyCreateCheckoutRequestCheckoutOptions(TypedDict):
    embed: NotRequired[Literal[True]]
    media: NotRequired[Literal[False]]
    logo: NotRequired[Literal[False]]
    desc: NotRequired[Literal[False]]
    discount: NotRequired[Literal[False]]
    dark: NotRequired[Literal[True]]
    subscription_preview: NotRequired[Literal[False]]
    button_color: NotRequired[str]


class _LemonsqueezyCreateCheckoutRequestCheckoutDataBillingAddress(TypedDict):
    country: NotRequired[str]
    zip: NotRequired[str]


class _LemonsqueezyCreateCheckoutRequestCheckoutDataVariantQuantities(TypedDict):
    variant_id: int
    quantity: int


class _LemonsqueezyCreateCheckoutRequestCheckoutData(TypedDict):
    email: NotRequired[str]
    name: NotRequired[str]
    billing_address: NotRequired[
        _LemonsqueezyCreateCheckoutRequestCheckoutDataBillingAddress
    ]
    tax_number: NotRequired[str]
    discount_code: NotRequired[str]
    custom: NotRequired[dict[str, str]]
    variant_quantities: NotRequired[
        list[_LemonsqueezyCreateCheckoutRequestCheckoutDataVariantQuantities]
    ]


class _LemonsqueezyCreateCheckoutRequestAttributes(TypedDict):
    custom_price: NotRequired[int]
    product_options: NotRequired[_LemonsqueezyCreateCheckoutRequestProductOptions]
    checkout_options: NotRequired[_LemonsqueezyCreateCheckoutRequestCheckoutOptions]
    checkout_data: NotRequired[_LemonsqueezyCreateCheckoutRequestCheckoutData]
    preview: NotRequired[bool]
    test_mode: NotRequired[bool]
    expires_at: str | None


class _LemonsqueezyCreateCheckoutRequestStoreRelationshipInner(TypedDict):
    type: Literal["stores"]
    id: str


class _LemonsqueezyCreateCheckoutRequestStoreRelationship(TypedDict):
    data: _LemonsqueezyCreateCheckoutRequestStoreRelationshipInner


class _LemonsqueezyCreateCheckoutRequestVariantRelationshipInner(TypedDict):
    type: Literal["variants"]
    id: str


class _LemonsqueezyCreateCheckoutRequestVariantRelationship(TypedDict):
    data: _LemonsqueezyCreateCheckoutRequestVariantRelationshipInner


class _LemonsqueezyCreateCheckoutRequestRelationships(TypedDict):
    store: _LemonsqueezyCreateCheckoutRequestStoreRelationship
    variant: _LemonsqueezyCreateCheckoutRequestVariantRelationship


class _LemonsqueezyCreateCheckoutRequestInner(TypedDict):
    type: Literal["checkouts"]
    attributes: _LemonsqueezyCreateCheckoutRequestAttributes
    relationships: _LemonsqueezyCreateCheckoutRequestRelationships


class LemonsqueezyCreateCheckoutRequest(TypedDict):
    data: _LemonsqueezyCreateCheckoutRequestInner
