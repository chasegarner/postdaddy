from typing import NotRequired, TypedDict

from shared.lemonsqueezy.objects.order import LemonsqueezyOrder


class _MetaInformation(TypedDict):
    event_name: str
    custom_data: NotRequired[dict[str, str]]


class _LemonsqueezyRelationshipLinks(TypedDict):
    related: str
    self: str


class _LemonsqueezyRelationshipType(TypedDict):
    links: _LemonsqueezyRelationshipLinks


class _LemonsqueezyOrderRelationships(
    TypedDict(
        "_LemonsqueezyHyphenatedAttributes",
        {
            "order-items": _LemonsqueezyRelationshipType,
            "license-keys": _LemonsqueezyRelationshipType,
            "discount-redemptions": _LemonsqueezyRelationshipType,
        },
    ),
):
    store: _LemonsqueezyRelationshipType
    customer: _LemonsqueezyRelationshipType
    subscriptions: _LemonsqueezyRelationshipType


class _LemonsqueezyOrderLinks(TypedDict):
    self: str


class _LemonsqueezyCreateProductWebhookData(LemonsqueezyOrder):
    relationships: _LemonsqueezyOrderRelationships
    links: _LemonsqueezyOrderLinks


class LemonsqueezyCreateProductWebhookEvent(TypedDict):
    meta: _MetaInformation
    data: _LemonsqueezyCreateProductWebhookData
