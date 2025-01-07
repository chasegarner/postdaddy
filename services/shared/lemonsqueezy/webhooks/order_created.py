from typing import Literal, NotRequired, ReadOnly, TypedDict

from shared.lemonsqueezy.objects.order import LemonsqueezyOrderWithRelationships


class _MetaInformation(TypedDict):
    event_name: ReadOnly[Literal["order_created"]]
    custom_data: ReadOnly[NotRequired[dict[str, str]]]


class LemonsqueezyOrderCreatedWebhook(TypedDict):
    meta: ReadOnly[_MetaInformation]
    data: ReadOnly[LemonsqueezyOrderWithRelationships]
