from typing import Literal, NotRequired, TypedDict

from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)


class _LemonsqueezySubscriptionCreatedWebhookMeta(TypedDict):
    event_name: Literal["subscription_updated"]
    custom_data: NotRequired[dict[str, str]]


class LemonsqueezySubscriptionUpdatedWebhook(TypedDict):
    meta: _LemonsqueezySubscriptionCreatedWebhookMeta
    data: LemonsqueezySubscriptionWithRelationships
