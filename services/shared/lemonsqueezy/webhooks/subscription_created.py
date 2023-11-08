from typing import Literal, NotRequired, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)
from shared.lemonsqueezy.objects.subscription import LemonsqueezySubscription


class _LemonsqueezySubscriptionCreatedWebhookMeta(TypedDict):
    event_name: Literal["subscription_created"]
    custom_data: NotRequired[dict[str, str]]


class _LemonsqueezySubscriptionCreatedWebhookDataRelationships(
    TypedDict(
        "_LemonsqueezySubscriptionCreatedWebhookDataHyphenatedRelationships",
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


class _LemonsqueezySubscriptionCreatedWebhookData(LemonsqueezySubscription):
    relationships: _LemonsqueezySubscriptionCreatedWebhookDataRelationships
    links: LemonsqueezySelfLinks


class LemonsqueezySubscriptionCreatedWebhook(TypedDict):
    meta: _LemonsqueezySubscriptionCreatedWebhookMeta
    data: _LemonsqueezySubscriptionCreatedWebhookData
