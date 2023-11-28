import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.types import RequestData
from shared.config import PricingConfig
from shared.error import InvalidInputError
from shared.event_manager import EventManager
from shared.events.account import SubscriptionDeletedEvent as EmSubscriptionDeletedEvent
from shared.events.model import EventType
from shared.payments.price import PricingManager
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
    event_manager: EventManager,
    pricing_manager: PricingManager,
    pricing_config: PricingConfig,
):
    event = cast(SubscriptionDeletedEvent, raw_event)
    subscription = event["data"]["object"]
    user_id = event["data"]["object"]["metadata"]["user_id"]

    is_manual_subscription_deletion = event["request"] is not None

    if is_manual_subscription_deletion:
        logger.warning(
            "Received manual subscription delete event for user %s, subscription id %s",
            user_id,
            subscription["id"],
        )
        _cancel_subscription(
            user_id,
            subscription,
            subscription_manager,
            stripe_manager,
            event_manager,
            manual_cancelation=True,
        )
        return

    updates = subscription_manager.get_pending_subscription_updates(subscription["id"])

    if not updates:
        logger.info(
            "Subscription deleted event received for subscription without pending updates for user %s subscription id %s, subscription is probably being canceled",
            user_id,
            subscription["id"],
        )
        _cancel_subscription(
            user_id,
            subscription,
            subscription_manager,
            stripe_manager,
            event_manager,
            manual_cancelation=False,
        )
        return

    # if updates["type"] == "cancel":
    #     _cancel_subscription(
    #         user_id,
    #         subscription,
    #         subscription_manager,
    #         stripe_manager,
    #         event_manager,
    #         manual_cancelation=False,
    #     )
    if updates["type"] == "downgrade":
        subscription_manager.delete_subscription(subscription["id"])
        payment_method_id = subscription["default_payment_method"]
        if not payment_method_id:
            logger.error(
                "Could not perform a subscription downgrade for user %s, subscription %s; subscription doesn't have a default payment method",
                user_id,
                subscription["id"],
            )
            return
        # This is annoying because I have to load the whole config in this service just to get the price id.
        # It makes sense because I want to store as little stripe data in subscriptions as possible, but
        # maybe rethink this another time.
        new_price_id = pricing_manager.get_price_for_product_type_and_tier(
            pricing_config=pricing_config,
            pricing_category="personal",
            subscription_plan=updates["new_plan"],
            period=updates["new_period"],
            tier="updates[pricing_tier]",
        )["id"]
        stripe_manager.create_subsequent_subscription(
            subscription["customer"],
            new_price_id,
            payment_method_id,
            subscription["metadata"],
        )


def _cancel_subscription(
    user_id: str,
    subscription: Subscription,
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
    event_manager: EventManager,
    *,
    manual_cancelation: bool,
):
    try:
        subscription_manager.delete_subscription(subscription["id"])
    except InvalidInputError:
        logger.exception(
            "Subscription row not found for delete subscription event, subscription %s; this might be a problem",
            subscription["id"],
        )

    event: EmSubscriptionDeletedEvent = {
        "event_type": EventType.SUBSCRIPTION_DELETED,
        "payload": {"manual_cancelation": manual_cancelation},
    }

    try:
        event_manager.run_event(user_id, event, retry_config={"max_retries": 3})
    except Exception:
        logger.exception(
            "Failed to enqueue SUBSCRIPTION_DELETED event for user id %s; event payload %s",
            user_id,
            event,
        )

    if payment_method_id := subscription["default_payment_method"]:
        stripe_manager.remove_payment_method(payment_method_id)
