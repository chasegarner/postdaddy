from typing import Literal, TypedDict


class _LemonsqueezyVariantAttributes(TypedDict):
    product_id: int
    name: str
    slug: str
    description: str
    price: int
    is_subscription: bool
    interval: Literal["day", "week", "month", "year"] | None
    interval_count: int | None
    has_free_trial: bool
    trial_interval: Literal["day", "week", "month", "year"]
    trial_interval_count: int
    pay_what_you_want: bool
    min_price: int
    suggested_price: int
    has_license_keys: bool
    license_activation_limit: int
    is_license_limit_unlimited: bool
    license_length_value: int
    license_length_unit: Literal["days", "months", "years"]
    is_license_length_unlimited: bool
    sort: int
    status: Literal["pending", "draft", "published"]
    status_formatted: str
    created_at: str
    updated_at: str
    test_mode: bool


class LemonsqueezyVariant(TypedDict):
    type: Literal["variants"]
    id: str
    attributes: _LemonsqueezyVariantAttributes
