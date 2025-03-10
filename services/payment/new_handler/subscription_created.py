import logging
from typing import TYPE_CHECKING, Any, Final, cast

from shared.alerts import send_notification
from shared.config import AppConfig
from shared.error import PreconditionError
from shared.event_manager import EventManager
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

if TYPE_CHECKING:
    from shared.events.account import SubscriptionCreatedEvent


logger: Final = logging.getLogger(__name__)


def handle(
    raw_webhook_data: dict[str, Any],
    lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
    app_config: AppConfig,
):
    webhook_data = cast(LemonsqueezySubscriptionCreatedWebhook, raw_webhook_data)
    raw_subscription_metadata = webhook_data["meta"].get("custom_data")

    if raw_subscription_metadata is None:
        error_message = "Subscription metadata is missing in the subscription_created Lemonsqueezy webhook"
        raise PreconditionError(error_message)

    subscription = webhook_data["data"]
    subscription_metadata = cast(
        PostDaddySubscriptionMetadata, raw_subscription_metadata
    )

    lemonsqueezy_adapter.create_customer(
        subscription_metadata["entity_id"],
        str(subscription["attributes"]["customer_id"]),
    )
    _provision_subscription(
        subscription,
        subscription_metadata,
        subscription_manager,
        event_manager,
        app_config,
    )

    logger.info(
        "Subscription provisioned for user %s with id %s",
        subscription_metadata["entity_id"],
        subscription["id"],
    )


def _provision_subscription(
    subscription: LemonsqueezySubscriptionWithRelationships,
    subscription_metadata: PostDaddySubscriptionMetadata,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
    app_config: AppConfig,
):
    entity_id = subscription_metadata["entity_id"]

    logger.info("Provisioning subscription for user %s", entity_id)

    price_data_for_variant = app_config["variant_id_to_pricing_data"][
        str(subscription["attributes"]["variant_id"])
    ]

    event: SubscriptionCreatedEvent = {
        "event_type": EventType.SUBSCRIPTION_CREATED,
        "payload": {
            "new_tier": (
                MarketingTier.PERSONAL
                if subscription_metadata["category"] == "personal"
                else MarketingTier.ENTERPRISE
            ),
            "plan": price_data_for_variant["plan"],
            "period": price_data_for_variant["period"],
            "category": subscription_metadata["category"],
            "timestamp": subscription["attributes"]["created_at"],
        },
    }

    try:
        event_manager.run_event(entity_id, event, retry_config={"max_retries": 3})
    except Exception:
        logger.exception(
            "Failed to enqueue SUBSCRIPTION_CREATED event for user id %s; event payload %s",
            entity_id,
            event,
        )
        raise

    comp = price_data_for_variant.get("comp", False)

    subscription_id = subscription["id"]
    subscription_manager.write_subscription(
        entity_id=entity_id,
        subscription_id=subscription_id,
        variant_id=str(subscription["attributes"]["variant_id"]),
        plan=price_data_for_variant["plan"],
        period=price_data_for_variant["period"],
        start_date=subscription["attributes"]["created_at"],
        period_end_date=subscription["attributes"][
            "renews_at"
        ],  # TODO: Grace period or listen for subscription_expired event
        comp=comp,
        external_status="active",
        card_brand=subscription["attributes"]["card_brand"],
        card_last4=subscription["attributes"]["card_last_four"],
    )

    if comp:
        subscription_manager.revoke_complimentary_subscription_offer(
            subscription_metadata["entity_id"]
        )

    send_notification(
        f"New {price_data_for_variant['period']} {price_data_for_variant['plan']} subscription created for {entity_id}"
    )
