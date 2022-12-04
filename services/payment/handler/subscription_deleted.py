import logging
from typing import Any, Literal, Optional, TypedDict, cast

from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.subscription import StripeSynchronizationError, SubscriptionManager


logger = logging.getLogger(__name__)


class _Subscription(TypedDict):
    id: str
    default_payment_method: Optional[str]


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


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    event = cast(SubscriptionDeletedEvent, raw_event)

    subscription = event["data"]["object"]

    try:
        subscription_manager.mark_subscription_as_deleted(subscription["id"])
    except StripeSynchronizationError:
        logger.exception(
            "Subscription row not found for delete subscription event; this might be a problem"
        )

    if payment_method_id := subscription["default_payment_method"]:
        stripe_manager.remove_payment_method(payment_method_id)
