from typing import NotRequired, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)
from shared.lemonsqueezy.objects.order import LemonsqueezyOrder


class _MetaInformation(TypedDict):
    event_name: str
    custom_data: NotRequired[dict[str, str]]


class _LemonsqueezyOrderRelationships(
    TypedDict(
        "_LemonsqueezyHyphenatedAttributes",
        {
            "order-items": LemonsqueezyRelationshipLinksItem,
            "license-keys": LemonsqueezyRelationshipLinksItem,
            "discount-redemptions": LemonsqueezyRelationshipLinksItem,
        },
    ),
):
    store: LemonsqueezyRelationshipLinksItem
    customer: LemonsqueezyRelationshipLinksItem
    subscriptions: LemonsqueezyRelationshipLinksItem


class _LemonsqueezyCreateProductWebhookData(LemonsqueezyOrder):
    relationships: _LemonsqueezyOrderRelationships
    links: LemonsqueezySelfLinks


class LemonsqueezyCreateProductWebhookEvent(TypedDict):
    meta: _MetaInformation
    data: _LemonsqueezyCreateProductWebhookData
