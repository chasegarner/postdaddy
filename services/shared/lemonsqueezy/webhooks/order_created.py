from typing import Literal, NotRequired, TypedDict

from shared.lemonsqueezy.objects.order import LemonsqueezyOrderWithRelationships


class _MetaInformation(TypedDict):
    event_name: Literal["order_created"]
    custom_data: NotRequired[dict[str, str]]


class LemonsqueezyOrderCreatedWebhook(TypedDict):
    meta: _MetaInformation
    data: LemonsqueezyOrderWithRelationships
