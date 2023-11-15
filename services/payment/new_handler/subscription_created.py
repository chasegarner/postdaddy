import logging
from typing import Any, cast

from shared.alerts import send_notification
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.events.account import SubscriptionCreatedEvent
from shared.events.model import EventType
from shared.lemonsqueezy.ls import (
    HighLevelLemonsqueezyAdapter,
    PostDaddySubscriptionMetadata,
)
from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)
from shared.lemonsqueezy.webhooks.subscription_created import (
    LemonsqueezySubscriptionCreatedWebhook,
)
from shared.marketing.model import MarketingTier
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


def handle(
    raw_webhook_data: dict[str, Any],
    lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
    webhook_data = cast(LemonsqueezySubscriptionCreatedWebhook, raw_webhook_data)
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
        "Subscription provisioned for user %s with id %s",
        subscription_metadata["entity_id"],
        subscription["id"],
    )

    lemonsqueezy_adapter.create_customer(
        subscription_metadata["entity_id"],
        str(subscription["attributes"]["customer_id"]),
    )
    _provision_subscription(
        subscription, subscription_metadata, subscription_manager, event_manager
    )
    _update_cached_card_info(subscription, subscription_manager)


def _provision_subscription(
    subscription: LemonsqueezySubscriptionWithRelationships,
    subscription_metadata: PostDaddySubscriptionMetadata,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
    entity_id = subscription_metadata["entity_id"]
    email_address = subscription_metadata.get("email_address", "email unavailable")

    logger.info("Provisioning subscription for user %s", entity_id)

    event: SubscriptionCreatedEvent = {
        "event_type": EventType.SUBSCRIPTION_CREATED,
        "payload": {
            "new_tier": MarketingTier.PERSONAL
            if subscription_metadata["category"] == "personal"
            else MarketingTier.ENTERPRISE,
            "plan": subscription_metadata["plan"],
            "period": subscription_metadata["period"],
            "category": subscription_metadata["category"],
            "timestamp": subscription["attributes"]["created_at"],
        },
    }

    try:
        event_manager.run_event(entity_id, event)
    except Exception:
        logger.exception(
            "Failed to enqueue SUBSCRIPTION_CREATED event for user id %s (%s); event payload %s",
            entity_id,
            email_address,
            event,
        )
        raise

    comp = subscription_metadata["comp"] == "true"

    subscription_id = subscription["id"]
    subscription_manager.write_subscription(
        entity_id=entity_id,
        subscription_id=subscription_id,
        variant_id=str(subscription["attributes"]["variant_id"]),
        plan=subscription_metadata["plan"],
        period=subscription_metadata["period"],
        start_date=subscription["attributes"]["created_at"],
        period_end_date=subscription["attributes"][
            "renews_at"
        ],  # TODO: Grace period or listen for subscription_expired event
        comp=comp,
    )

    send_notification(
        f"New {subscription_metadata['period']} {subscription_metadata['plan']} subscription created for {entity_id} ({email_address})"
    )


def _update_cached_card_info(
    subscription: LemonsqueezySubscriptionWithRelationships,
    subscription_manager: SubscriptionManager,
):
    subscription_manager.update_subscription_card_info(
        subscription["id"],
        brand=subscription["attributes"]["card_brand"],
        last4=subscription["attributes"]["card_last_four"],
    )
