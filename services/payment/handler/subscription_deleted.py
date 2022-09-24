from typing import Any, Literal, TypedDict, cast

from .types import RequestData
from shared.subscription import SubscriptionManager


class _Subscription(TypedDict):
    id: str


class _SubscriptionDeletedData(TypedDict):
    object: _Subscription


class SubscriptionDeletedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _SubscriptionDeletedData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["customer.subscription.deleted"]


def handle(raw_event: dict[str, Any], subscription_manager: SubscriptionManager):
    event = cast(SubscriptionDeletedEvent, raw_event)

    subscription_id = event["data"]["object"]["id"]
    subscription_manager.mark_subscription_as_deleted(subscription_id)
