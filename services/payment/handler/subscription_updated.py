from typing import Any, Literal, TypedDict, cast

from .types import RequestData


class _PreviousSubscriptionAttributes(TypedDict):
    status: str


class _SubscriptionUpdatedData(TypedDict):
    object: Any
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


def handle(raw_event: dict[str, Any]):
    event = cast(SubscriptionUpdatedEvent, raw_event)
    # Don't do anything for the first subscription updated message
    # Provisioning is handled by the first invoice paid event
    if event["data"]["previous_attributes"]["status"] == "incomplete":
        return
