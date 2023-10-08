import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.common import provision_subscription, update_cached_card_info
from payment.handler.types import RequestData
from shared.event_manager import EventManager
from shared.stripe import StripeManager
from shared.stripe_types import Subscription
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


class _SubscriptionCreatedData(TypedDict):
    object: Subscription


class SubscriptionCreatedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _SubscriptionCreatedData
    livemode: bool
    pending_webhooks: int
    request: RequestData | None
    type: Literal["customer.subscription.created"]


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
    event_manager: EventManager,
):
    event = cast(SubscriptionCreatedEvent, raw_event)
    subscription = event["data"]["object"]
    user_id = event["data"]["object"]["metadata"]["user_id"]

    if subscription["status"] == "incomplete":
        # TODO: If a new subscription derived from a downgrade is incomplete, payment has either failed or requires
        # additional authorization.
        # Right now, for downgraded subscriptions, this essentially acts as a non-renewal/cancelation since the subscription
        # isn't complete, and there's no reference to the subscription saved anywhere.
        return

    logger.info(
        "Subscription for user %s with ID %s created", user_id, subscription["id"]
    )

    if subscription["status"] == "active":
        # Subscriptions that are immediately active upon creation are subscriptions created from downgrades
        logger.info(
            "Downgrade subscription provisioned for user %s with id %s",
            user_id,
            subscription["id"],
        )
        provision_subscription(subscription, subscription_manager, event_manager)
        update_cached_card_info(subscription, subscription_manager, stripe_manager)
