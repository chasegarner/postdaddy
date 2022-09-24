from typing import Any, Literal, TypedDict, cast

from .types import RequestData
from shared.subscription import SubscriptionManager


class _PreviousSubscriptionAttributes(TypedDict, total=False):
    status: str
    cancel_at_period_end: bool


class _Subscription(TypedDict):
    id: str


class _SubscriptionUpdatedData(TypedDict):
    object: _Subscription
    previous_attributes: _PreviousSubscriptionAttributes


class SubscriptionUpdatedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _SubscriptionUpdatedData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["customer.subscription.updated"]


def handle(raw_event: dict[str, Any], subscription_manager: SubscriptionManager):
    event = cast(SubscriptionUpdatedEvent, raw_event)

    subscription_id = event["data"]["object"]["id"]
    # We determine the type of sub-event by the previous attributes of the subscription.
    previous_attributes = event["data"]["previous_attributes"]

    # Don't do anything for the first subscription updated message
    # Provisioning is handled by the first invoice paid event
    if previous_attributes.get("status") == "incomplete":
        return

    if previous_attributes.get("cancel_at_period_end") is True:
        subscription_manager.confirm_subscription_restored(subscription_id)
    elif previous_attributes.get("cancel_at_period_end") is False:
        subscription_manager.confirm_subscription_canceled(subscription_id)
