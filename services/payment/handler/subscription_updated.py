import logging
from typing import Any, Literal, Optional, TypedDict, cast

from payment.handler.common import update_cached_card_info
from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.subscription import SubscriptionManager


logger = logging.getLogger(__name__)


class _SimplePlan(TypedDict):
    id: str
    amount: int
    amount_decimal: str
    created: int
    metadata: dict[str, Any]
    product: str


class _FullPlan(_SimplePlan):
    object: Literal["plan"]
    active: bool
    aggregate_usage: Any
    billing_scheme: str
    currency: str
    interval: str  # Use this instead of metadata?
    interval_count: int
    livemode: bool
    metadata: dict[str, Any]
    nickname: Optional[str]
    tiers_mode: Any
    transform_usage: Any
    trial_period_days: Any
    usage_type: str


class _PreviousSubscriptionAttributes(TypedDict, total=False):
    status: str
    cancel_at_period_end: bool
    plan: _SimplePlan
    default_payment_method: str


class _Subscription(TypedDict):
    id: str
    default_payment_method: Optional[str]
    metadata: dict[str, Any]
    plan: _FullPlan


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

    # Provision for the initial subscription
    if previous_attributes.get("status") == "incomplete":
        _provision_service(subscription, subscription_manager)
        _update_cached_card_information(
            subscription, subscription_manager, stripe_manager
        )
        return

    # if previous_attributes.get("plan"):
    #     new_plan = event["data"]["object"]["plan"]
    #     new_plan_metadata = new_plan["metadata"]
    #     subscription_manager.handle_subscription_change()

    if previous_attributes.get("cancel_at_period_end") is True:
        subscription_manager.confirm_subscription_restored(subscription_id)
    elif previous_attributes.get("cancel_at_period_end") is False:
        subscription_manager.confirm_subscription_canceled(subscription_id)

    if previous_attributes.get("default_payment_method"):
        _update_cached_card_information(
            subscription, subscription_manager, stripe_manager
        )


def _provision_service(
    subscription: _Subscription, subscription_manager: SubscriptionManager
):
    subscription_metadata = subscription["metadata"]
    price_metadata = subscription["plan"]["metadata"]
    amount = subscription["plan"]["amount"]
    subscription_id = subscription["id"]
    subscription_manager.write_subscription(
        principal_id=subscription_metadata["user_id"],
        stripe_subscription_id=subscription_id,
        type=price_metadata["tier"],
        duration=price_metadata["period"],
        amount=amount,
        currency=subscription["plan"]["currency"],
    )


def _update_cached_card_information(
    subscription: _Subscription,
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
