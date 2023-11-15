import logging
from typing import Any, cast

from shared.error import InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.events.account import SubscriptionDeletedEvent as EmSubscriptionDeletedEvent
from shared.events.model import EventType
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
        subscription_metadata.get("initial_email", "email unavailable"),
    )

    new_status = subscription["attributes"]["status"]

    if new_status == "expired":
        _handle_expired_subscription(
            subscription_metadata["entity_id"],
            subscription["id"],
            subscription_manager,
            event_manager,
        )
        return
    elif new_status == "unpaid":
        # TODO: Cancel
        return

    subscription_manager.update_subscription_data(
        subscription["id"],
        card_brand=subscription["attributes"]["card_brand"],
        card_last4=subscription["attributes"]["card_last_four"],
        external_status=subscription["attributes"]["status"],
    )


def _handle_expired_subscription(
    user_id: str,
    subscription_id: str,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
    try:
        subscription_manager.delete_subscription(subscription_id)
    except InvalidInputError:
        logger.exception(
            "Subscription row not found for subscription expired event, subscription %s; this might be a problem",
            subscription_id,
        )

    event: EmSubscriptionDeletedEvent = {
        "event_type": EventType.SUBSCRIPTION_DELETED,
        # TODO: manual_cancelation can be considered dead code since there's no way to force delete a subscription with LS
        "payload": {"manual_cancelation": False},
    }

    try:
        event_manager.run_event(user_id, event)
    except Exception:
        logger.exception(
            "Failed to enqueue subscription expired event for user id %s; event payload %s",
            user_id,
            event,
        )
