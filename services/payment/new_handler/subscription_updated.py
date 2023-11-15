import logging
from typing import Any, cast

from payment.new_handler.common import update_cached_card_info
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.lemonsqueezy.ls import (
    HighLevelLemonsqueezyAdapter,
    PostDaddySubscriptionMetadata,
)
from shared.lemonsqueezy.webhooks.subscription_updated import (
    LemonsqueezySubscriptionUpdatedWebhook,
)
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)

# TODO: Update "external_status"
# TODO: Update expiration date
# TODO: Handle subscription upgrade
# TODO: Handle subscription downgrade request


def handle(
    raw_webhook_data: dict[str, Any],
    lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
    webhook_data = cast(LemonsqueezySubscriptionUpdatedWebhook, raw_webhook_data)
    raw_subscription_metadata = webhook_data["meta"].get("custom_data")

    if raw_subscription_metadata is None:
        raise PreconditionError(
            "Subscription metadata is missing in the subscription_created Lemonsqueezy webhook"
        )

    subscription = webhook_data["data"]
    subscription_metadata = cast(
        PostDaddySubscriptionMetadata, raw_subscription_metadata
    )

    logger.info(
        "Subscription %s updated for user %s (%s)",
        subscription["id"],
        subscription_metadata["entity_id"],
        subscription_metadata["initial_email"],
    )

    update_cached_card_info(subscription, subscription_manager)
