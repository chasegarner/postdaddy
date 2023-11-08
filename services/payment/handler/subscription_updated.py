import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.common import provision_subscription, update_cached_card_info
from payment.handler.types import RequestData
from shared.event_manager import EventManager
from shared.stripe import StripeManager
from shared.stripe_types import PendingUpdate, SimplePlan, Subscription
from shared.subscription import SubscriptionManager
from shared.util import get_iso_time_string_from_epoch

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
    event_manager: EventManager,
):
    event = cast(SubscriptionUpdatedEvent, raw_event)

    subscription = event["data"]["object"]
    # subscription_id = subscription["id"]
    # We determine the type of sub-event by the previous attributes of the subscription.
    previous_attributes = event["data"]["previous_attributes"]

    user_id = event["data"]["object"]["metadata"]["user_id"]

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
        logger.info(
            "More payment info required for user %s with id %s",
            user_id,
            subscription["id"],
        )
        return

    # This block initially provisions the subscription. invoice.paid handles subscription renewals.
    if (
        previous_attributes.get("status") == "incomplete"
        and subscription["status"] == "active"
    ):
        logger.info(
            "Subscription provisioned for user %s with id %s",
            user_id,
            subscription["id"],
        )
        stripe_manager.delete_incomplete_subscription_reference(
            subscription["customer"], subscription["items"]["data"][0]["price"]["id"]
        )
        provision_subscription(subscription, subscription_manager, event_manager)
        update_cached_card_info(subscription, subscription_manager, stripe_manager)
        return

    # Handles subscription upgrades
    if previous_attributes.get("plan"):
        logger.info(
            "Received subscription plan/period upgrade event for user %s, subscription id %s",
            user_id,
            subscription["id"],
        )
        new_plan = event["data"]["object"]["plan"]
        new_end_date = event["data"]["object"]["current_period_end"]
        new_plan_metadata = new_plan["metadata"]
        subscription_manager.change_subscription_immediately(
            user_id,
            new_plan_metadata["plan"],
            new_plan_metadata["period"],
            get_iso_time_string_from_epoch(new_end_date),
            new_plan["amount"],
            new_plan["currency"],
        )
        stripe_manager.undo_subscription_cancellation(subscription["id"])

    # If the card information was changed, update the internal credit card record (used to display the card to the user)
    if (
        previous_attributes.get("default_payment_method")
        or not subscription["default_payment_method"]
    ):
        logger.info(
            "Payment info changed for user id %s, subscription id %s",
            user_id,
            subscription["id"],
        )
        update_cached_card_info(subscription, subscription_manager, stripe_manager)
