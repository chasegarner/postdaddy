import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.types import RequestData
from shared.error import InvalidInputError
from shared.stripe import StripeManager
from shared.stripe_types import Subscription
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


class _SubscriptionDeletedData(TypedDict):
    object: Subscription


class SubscriptionDeletedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _SubscriptionDeletedData
    livemode: bool
    pending_webhooks: int
    request: RequestData | None
    type: Literal["customer.subscription.deleted"]


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    event = cast(SubscriptionDeletedEvent, raw_event)
    subscription = event["data"]["object"]

    if event["request"] is not None:
        # This event was triggered by a manual action, so we can safely delete the subscription
        # without worrying about pending updates.
        logger.warning(
            "Received manual subscription delete event for subscription id %s",
            subscription["id"],
        )
        subscription_manager.delete_subscription(subscription["id"])
        if payment_method_id := subscription["default_payment_method"]:
            stripe_manager.remove_payment_method(payment_method_id)
        return

    updates = subscription_manager.get_pending_subscription_updates(subscription["id"])

    if not updates:
        logger.error(
            "Subscription deleted event received for subscription without pending updates for subscription id %s",
            subscription["id"],
        )
        logger.error("Stripe is out of sync with the subscriptions database")
        return

    if updates["type"] == "cancel":
        try:
            subscription_manager.delete_subscription(subscription["id"])
        except InvalidInputError:
            logger.exception(
                "Subscription row not found for delete subscription event; this might be a problem"
            )

        if payment_method_id := subscription["default_payment_method"]:
            stripe_manager.remove_payment_method(payment_method_id)
    elif updates["type"] == "downgrade":
        # TODO (Launch): Subscription downgrades not implemented...
        # Delete the current subscription
        # Create a new subscription with the default_payment_method
        pass
