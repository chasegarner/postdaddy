import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.types import RequestData
from shared.subscription import StripeSynchronizationError, SubscriptionManager


logger = logging.getLogger(__name__)


class _Customer(TypedDict):
    id: str
    object: Literal["customer"]
    ...


class _CustomerDeletedData(TypedDict):
    object: _Customer


class CustomerDeletedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _CustomerDeletedData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["customer.deleted"]


def handle(raw_event: dict[str, Any], subscription_manager: SubscriptionManager):
    event = cast(CustomerDeletedEvent, raw_event)

    customer = event["data"]["object"]

    try:
        subscription_manager.delete_stripe_customer(customer["id"])
    except StripeSynchronizationError:
        logger.exception(
            "Stripe customer not found for delete event; this might be a problem"
        )
