from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezySubscriptionAttributesPause(TypedDict):
    mode: ReadOnly[Literal["void", "free"]]
    resumes_at: ReadOnly[str]


class _LemonsqueezySubscriptionAttributesFirstSubscriptionItem(TypedDict):
    id: ReadOnly[int]
    subscription_id: ReadOnly[int]
    price_id: ReadOnly[int]
    quantity: ReadOnly[int]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]


class _LemonsqueezySubscriptionAttributesUrls(TypedDict):
    update_payment_method: ReadOnly[str]
    customer_portal: ReadOnly[str]


class _LemonsqueezySubscriptionAttributes(TypedDict):
    store_id: ReadOnly[int]
    customer_id: ReadOnly[int]
    order_id: ReadOnly[int]
    order_item_id: ReadOnly[int]
    product_id: ReadOnly[int]
    variant_id: ReadOnly[int]
    product_name: ReadOnly[str]
    variant_name: ReadOnly[str]
    user_name: ReadOnly[str]
    user_email: ReadOnly[str]
    status: ReadOnly[
        Literal[
            "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
        ]
    ]
    status_formatted: ReadOnly[str]
    card_brand: ReadOnly[
        Literal[
            "visa", "mastercard", "amex", "discover", "jcb", "diners", "unionpay", ""
        ]
    ]
    card_last_four: ReadOnly[str]
    pause: ReadOnly[_LemonsqueezySubscriptionAttributesPause | None]
    cancelled: ReadOnly[bool]
    trial_ends_at: ReadOnly[str | None]
    billing_anchor: ReadOnly[int]
    first_subscription_item: ReadOnly[
        _LemonsqueezySubscriptionAttributesFirstSubscriptionItem
    ]
    urls: ReadOnly[_LemonsqueezySubscriptionAttributesUrls]
    renews_at: ReadOnly[str]
    ends_at: ReadOnly[str | None]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


# TODO: Could make this more expressive by making different variants where status attributes are tied together
# For example, when "status" == "paused", the "pause" field is non-null. For all other statuses, pause is always null.
# https://docs.lemonsqueezy.com/api/subscriptions#the-subscription-object
class LemonsqueezySubscription(TypedDict):
    type: ReadOnly[Literal["subscriptions"]]
    id: ReadOnly[str]
    attributes: ReadOnly[_LemonsqueezySubscriptionAttributes]


class _LemonsqueezySubscriptionRelationships(
    TypedDict(
        "_LemonsqueezySubscriptionHyphenatedRelationships",
        {
            "order-item": ReadOnly[LemonsqueezyRelationshipLinksItem],
            "subscription-items": ReadOnly[LemonsqueezyRelationshipLinksItem],
            "subscription-invoices": ReadOnly[LemonsqueezyRelationshipLinksItem],
        },
    ),
):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    customer: ReadOnly[LemonsqueezyRelationshipLinksItem]
    order: ReadOnly[LemonsqueezyRelationshipLinksItem]
    product: ReadOnly[LemonsqueezyRelationshipLinksItem]
    variant: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezySubscriptionWithRelationships(LemonsqueezySubscription):
    relationships: ReadOnly[_LemonsqueezySubscriptionRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
