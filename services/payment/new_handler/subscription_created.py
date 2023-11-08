import logging
from typing import cast

from payment.new_handler.types import PostDaddySubscriptionMetadata
from shared.alerts import send_notification
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.events.account import SubscriptionCreatedEvent
from shared.events.model import EventType
from shared.lemonsqueezy.adapter import HighLevelLemonsqueezyAdapter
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
    webhook_data: LemonsqueezySubscriptionCreatedWebhook,
    lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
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
        subscription_metadata["user_id"],
        subscription["id"],
    )

    lemonsqueezy_adapter.create_customer(
        subscription_metadata["user_id"], str(subscription["attributes"]["customer_id"])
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
    user_id = subscription_metadata["user_id"]
    email_address = subscription_metadata.get("email_address", "email unavailable")

    logger.info("Provisioning subscription for user %s", user_id)

    event: SubscriptionCreatedEvent = {
        "event_type": EventType.SUBSCRIPTION_CREATED,
        "payload": {
            "new_tier": MarketingTier.PERSONAL
            if subscription_metadata["category"] == "personal"
            else MarketingTier.ENTERPRISE,
            "plan": subscription_metadata["plan"],
            "period": subscription_metadata["period"],
            "category": "personal",
            "tier": subscription_metadata["pricing_tier"],
            "timestamp": subscription["attributes"]["created_at"],
        },
    }

    try:
        event_manager.run_event(user_id, event)
    except Exception:
        logger.exception(
            "Failed to enqueue SUBSCRIPTION_CREATED event for user id %s (%s); event payload %s",
            user_id,
            email_address,
            event,
        )
        raise

    subscription_id = subscription["id"]
    subscription_manager.write_subscription(
        entity_id=user_id,
        subscription_id=subscription_id,
        product_id=str(subscription["attributes"]["product_id"]),
        variant_id=str(subscription["attributes"]["variant_id"]),
        plan=subscription_metadata["plan"],
        period=subscription_metadata["period"],
        start_date=subscription["attributes"]["created_at"],
        period_end_date=subscription["attributes"]["renews_at"],
        pricing_tier=subscription_metadata["pricing_tier"],
        comp=subscription_metadata["comp"],
        external_status="active",
    )

    send_notification(
        f"New {subscription_metadata['period']} {subscription_metadata['plan']} subscription created for {user_id} ({email_address})"
    )


def _update_cached_card_info(
    subscription: LemonsqueezySubscriptionWithRelationships,
    subscription_manager: SubscriptionManager,
):
    subscription_manager.update_subscription_card_info(
        subscription["id"],
        brand=subscription["attributes"]["card_brand"],
        last4=subscription["attributes"]["card_last_four"],
        update_payment_method_url=subscription["attributes"]["urls"][
            "update_payment_method"
        ],
    )
