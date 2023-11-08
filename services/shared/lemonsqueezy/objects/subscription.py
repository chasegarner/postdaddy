from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezySubscriptionAttributesPause(TypedDict):
    mode: Literal["void", "free"]
    resumes_at: str


class _LemonsqueezySubscriptionAttributesFirstSubscriptionItem(TypedDict):
    id: int
    subscription_id: int
    price_id: int
    quantity: int
    created_at: str
    updated_at: str


class _LemonsqueezySubscriptionAttributesUrls(TypedDict):
    update_payment_method: str
    customer_portal: str


class _LemonsqueezySubscriptionAttributes(TypedDict):
    store_id: int
    customer_id: int
    order_id: int
    order_item_id: int
    product_id: int
    variant_id: int
    product_name: str
    variant_name: str
    user_name: str
    user_email: str
    status: Literal[
        "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
    ]
    status_formatted: str
    card_brand: Literal[
        "visa", "mastercard", "amex", "discover", "jcb", "diners", "unionpay", ""
    ]
    card_last_four: str
    pause: _LemonsqueezySubscriptionAttributesPause | None
    cancelled: bool
    trial_ends_at: str | None
    billing_anchor: int
    first_subscription_item: _LemonsqueezySubscriptionAttributesFirstSubscriptionItem
    urls: _LemonsqueezySubscriptionAttributesUrls
    renews_at: str
    ends_at: str | None
    created_at: str
    updated_at: str
    test_mode: bool


# TODO: Could make this more expressive by making different variants where status attributes are tied together
# For example, when "status" == "paused", the "pause" field is non-null. For all other statuses, pause is always null.
# https://docs.lemonsqueezy.com/api/subscriptions#the-subscription-object
class LemonsqueezySubscription(TypedDict):
    type: Literal["subscriptions"]
    id: str
    attributes: _LemonsqueezySubscriptionAttributes


class _LemonsqueezySubscriptionRelationships(
    TypedDict(
        "_LemonsqueezySubscriptionHyphenatedRelationships",
        {
            "order-item": LemonsqueezyRelationshipLinksItem,
            "subscription-items": LemonsqueezyRelationshipLinksItem,
            "subscription-invoices": LemonsqueezyRelationshipLinksItem,
        },
    ),
):
    store: LemonsqueezyRelationshipLinksItem
    customer: LemonsqueezyRelationshipLinksItem
    order: LemonsqueezyRelationshipLinksItem
    product: LemonsqueezyRelationshipLinksItem
    variant: LemonsqueezyRelationshipLinksItem


class LemonsqueezySubscriptionWithRelationships(LemonsqueezySubscription):
    relationships: _LemonsqueezySubscriptionRelationships
    links: LemonsqueezySelfLinks
