import logging
from typing import Any, cast

from shared.config import AppConfig, is_personal_subscription_plan_downgrade
from shared.error import InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.events.account import SubscriptionDeletedEvent as EmSubscriptionDeletedEvent
from shared.events.model import EventType
from shared.lemonsqueezy.ls import PostDaddySubscriptionMetadata
from shared.lemonsqueezy.webhooks.subscription_updated import (
    LemonsqueezySubscriptionUpdatedWebhook,
)
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


def handle(
    raw_webhook_data: dict[str, Any],
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
    app_config: AppConfig,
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
        "Subscription %s updated for user %s",
        subscription["id"],
        subscription_metadata["entity_id"],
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

    existing_subscription = subscription_manager.get_subscription(
        subscription_metadata["entity_id"]
    )

    if existing_subscription is None:
        raise PreconditionError(
            f"Entity {subscription_metadata['entity_id']} has no existing subscription"
        )

    new_variant_id = str(subscription["attributes"]["variant_id"])
    existing_variant_id = existing_subscription.variant_id

    new_subscription_terms = app_config["variant_id_to_pricing_data"][new_variant_id]

    if new_variant_id == existing_variant_id:
        logger.warning(
            "The new subscription variant is equal to the previous; %s", new_variant_id
        )
        if existing_subscription.staged_downgrade:
            logger.warning("Reverting the subscription type")
            subscription_manager.cancel_staged_downgrade(
                subscription_metadata["entity_id"]
            )
    else:
        logger.warning(
            "The new variant ID is not equal to the old; old: %s, new %s",
            existing_variant_id,
            new_variant_id,
        )
        logger.warning("Old is type %s", type(existing_variant_id))
        logger.warning("New is type %s", type(new_variant_id))
        if (
            existing_subscription.billing_date
            != subscription["attributes"]["renews_at"]
            and existing_subscription.staged_downgrade
        ):
            logger.warning(
                "The existing subscription bill date is not the same as the new date, %s, %s",
                existing_subscription.billing_date,
                subscription["attributes"]["renews_at"],
            )
            logger.warning(
                "We're acting on a downgrade since there's a pending downgrade and the billing dates are different"
            )
            # Update the recorded subscription to match the downgraded variant from Lemonsqueezy
            subscription_manager.update_subscription_immediately(
                subscription_metadata["entity_id"],
                new_subscription_terms["plan"],
                new_subscription_terms["period"],
                new_variant_id=new_variant_id,
            )
        else:
            logger.warning("We're calculating an upgrade or downgrade")
            existing_subscription_terms = app_config["variant_id_to_pricing_data"][
                existing_subscription.variant_id
            ]

            logger.warning("Existing terms: %s", existing_subscription_terms)
            logger.warning("New terms: %s", new_subscription_terms)

            plan_downgrade = is_personal_subscription_plan_downgrade(
                app_config["pricing"],
                existing_subscription_terms["plan"],
                new_subscription_terms["plan"],
            )
            period_downgrade = (
                existing_subscription_terms["period"] == "annual"
                and new_subscription_terms["period"] == "monthly"
            )

            logger.warning(
                "Plan downgrade? %s; Period downgrade? %s",
                plan_downgrade,
                period_downgrade,
            )

            if plan_downgrade or period_downgrade:
                logger.warning("Writing a pending downgrade")
                subscription_manager.prepare_subscription_downgrade(
                    existing_subscription.id,
                    new_subscription_terms["plan"],
                    new_subscription_terms["period"],
                    plan_downgrade=plan_downgrade,
                    period_downgrade=period_downgrade,
                    new_variant_id=new_variant_id,
                )
            else:
                logger.warning("Upgrade detected, writing immediately")
                subscription_manager.update_subscription_immediately(
                    subscription_metadata["entity_id"],
                    new_subscription_terms["plan"],
                    new_subscription_terms["period"],
                    new_variant_id,
                )

    logger.warning("Updating general subscription info")
    subscription_manager.update_subscription_data(
        subscription["id"],
        card_brand=subscription["attributes"]["card_brand"],
        card_last4=subscription["attributes"]["card_last_four"],
        external_status=subscription["attributes"]["status"],
        period_end_date=subscription["attributes"]["renews_at"],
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
