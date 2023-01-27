import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.common import update_cached_card_info
from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.stripe_types import PendingUpdate, SimplePlan, Subscription
from shared.subscription import SubscriptionManager


logger = logging.getLogger(__name__)


class _PreviousSubscriptionAttributes(TypedDict, total=False):
    status: str
    cancel_at_period_end: bool
    plan: SimplePlan
    default_payment_method: str
    pending_update: PendingUpdate


class _SubscriptionUpdatedData(TypedDict):
    object: Subscription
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


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    event = cast(SubscriptionUpdatedEvent, raw_event)

    subscription = event["data"]["object"]
    subscription_id = subscription["id"]
    # We determine the type of sub-event by the previous attributes of the subscription.
    previous_attributes = event["data"]["previous_attributes"]

    # pending_update is visible when an update subscription API call is completed, but the subscription
    # cannot be updated immediately. This can occur for 2 reasons:
    #
    #   1. The payment requires manual authorization (like 3D Secure)
    #   2. The payment method is not valid (eg: expired card, etc.)
    #
    #  This state change should not be handled here because it is handled interactively.
    if (
        previous_attributes.get("pending_update") is None
        and event["data"]["object"]["pending_update"] is not None
    ):
        return

    # This block initially provisions the subscription. invoice.paid handles subscription renewals.
    if (
        previous_attributes.get("status") == "incomplete"
        and subscription["status"] == "active"
    ):
        _provision_service(subscription, subscription_manager)
        _update_cached_card_information(
            subscription, subscription_manager, stripe_manager
        )
        return

    # Handles subscription upgrades and downgrades
    if previous_attributes.get("plan"):
        user_id = event["data"]["object"]["metadata"]["user_id"]
        logger.info(
            "Received subscription plan/period change event for user %s", user_id
        )
        new_plan = event["data"]["object"]["plan"]
        new_plan_metadata = new_plan["metadata"]
        subscription_manager.change_subscription(
            user_id,
            new_plan_metadata["plan"],
            new_plan_metadata["period"],
            new_plan["amount"],
            new_plan["currency"],
        )

    # Synchronizes Stripe cancellation state with the application.
    if (
        previous_attributes.get("cancel_at_period_end") is True
        and subscription["cancel_at_period_end"] is False
    ):
        subscription_manager.restore_subscription(subscription_id)
    elif (
        previous_attributes.get("cancel_at_period_end") is False
        and subscription["cancel_at_period_end"] is True
    ):
        subscription_manager.cancel_subscription(subscription_id)

    # If the card information was changed, update the internal credit card record (used to display the card to the user)
    if previous_attributes.get("default_payment_method"):
        _update_cached_card_information(
            subscription, subscription_manager, stripe_manager
        )


def _provision_service(
    subscription: Subscription, subscription_manager: SubscriptionManager
):
    subscription_metadata = subscription["metadata"]
    user_id = subscription_metadata["user_id"]

    logger.info("Provisioning subscription for user %s", user_id)

    price_metadata = subscription["plan"]["metadata"]
    amount = subscription["plan"]["amount"]
    subscription_id = subscription["id"]
    subscription_manager.write_subscription(
        principal_id=user_id,
        stripe_subscription_id=subscription_id,
        plan=price_metadata["plan"],
        period=price_metadata["period"],
        amount=amount,
        currency=subscription["plan"]["currency"],
        pricing_tier=price_metadata.get("pricing_tier"),
    )


def _update_cached_card_information(
    subscription: Subscription,
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    new_payment_method_id = subscription["default_payment_method"]
    if new_payment_method_id:
        update_cached_card_info(
            subscription["id"],
            new_payment_method_id,
            subscription_manager,
            stripe_manager,
        )
    else:
        logger.warn("New payment method is NULL?")
