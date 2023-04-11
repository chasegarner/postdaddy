import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.types import RequestData
from payment.price import PricingManager
from shared.config import PricingModel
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
    pricing_manager: PricingManager,
    pricing_config: PricingModel,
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
        subscription_manager.delete_subscription(subscription["id"])
        payment_method_id = subscription["default_payment_method"]
        if not payment_method_id:
            logger.error(
                "Could not perform a subscription downgrade for subscription %s; subscription doesn't have a default payment method",
                subscription["id"],
            )
            return
        # This is annoying because I have to load the whole config in this service just to get the price id.
        # It makes sense because I want to store as little stripe data in subscriptions as possible, but
        # maybe rethink this another time.
        new_price_id = pricing_manager.get_price_id_for_product_type_and_tier(
            pricing_config=pricing_config,
            pricing_category="personal",
            subscription_plan=updates["new_plan"],
            period=updates["new_period"],
            tier=updates["pricing_tier"],
        )
        stripe_manager.create_subsequent_subscription(
            subscription["customer"],
            new_price_id,
            payment_method_id,
            subscription["metadata"],
        )
