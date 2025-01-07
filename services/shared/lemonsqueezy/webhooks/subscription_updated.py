from typing import Literal, NotRequired, ReadOnly, TypedDict

from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)


class _LemonsqueezySubscriptionCreatedWebhookMeta(TypedDict):
    event_name: ReadOnly[Literal["subscription_updated"]]
    custom_data: ReadOnly[NotRequired[dict[str, str]]]


class LemonsqueezySubscriptionUpdatedWebhook(TypedDict):
    meta: ReadOnly[_LemonsqueezySubscriptionCreatedWebhookMeta]
    data: ReadOnly[LemonsqueezySubscriptionWithRelationships]
