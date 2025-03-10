from datetime import timedelta
import logging
from typing import TYPE_CHECKING, Any, Final, cast

from shared.config import AppConfig
from shared.date import get_datetime_from_iso_string
from shared.error import InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.events.model import EventType
from shared.lemonsqueezy.ls import (
    HighLevelLemonsqueezyAdapter,
    PostDaddySubscriptionMetadata,
)
from shared.lemonsqueezy.webhooks.subscription_updated import (
    LemonsqueezySubscriptionUpdatedWebhook,
)
from shared.subscription import SubscriptionManager

if TYPE_CHECKING:
    from shared.events.account import (
        SubscriptionDeletedEvent as EmSubscriptionDeletedEvent,
    )
    from shared.events.computed_usage import UpdateEntityStartDateEvent

logger: Final = logging.getLogger(__name__)


def handle(
    raw_webhook_data: dict[str, Any],
    subscription_manager: SubscriptionManager,
    lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
    event_manager: EventManager,
    app_config: AppConfig,
):
    webhook_data = cast(LemonsqueezySubscriptionUpdatedWebhook, raw_webhook_data)
    raw_subscription_metadata = webhook_data["meta"].get("custom_data")

    if raw_subscription_metadata is None:
        error_message = "Subscription metadata is missing in the subscription_updated Lemonsqueezy webhook"
        raise PreconditionError(error_message)

    subscription = webhook_data["data"]
    subscription_metadata = cast(
        PostDaddySubscriptionMetadata, raw_subscription_metadata
    )

    logger.info(
        "Attempting to update subscription #%s for user %s",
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
        lemonsqueezy_adapter.cancel_subscription(subscription["id"])
        return

    existing_subscription = subscription_manager.get_subscription(
        subscription_metadata["entity_id"]
    )

    if existing_subscription is None:
        # Sometimes we'll get a subscription_updated just before a subscription_created event
        # This time check handles that race condition to prevent an unnecessary error alarm.
        created_time = get_datetime_from_iso_string(
            subscription["attributes"]["created_at"]
        )
        update_time = get_datetime_from_iso_string(
            subscription["attributes"]["updated_at"]
        )
        time_difference = update_time - created_time
        if time_difference <= timedelta(seconds=10):
            return

        error_message = (
            f"Entity {subscription_metadata['entity_id']} has no existing subscription"
        )
        raise PreconditionError(error_message)

    if (
        existing_subscription.staged_downgrade
        and not existing_subscription.is_canceled()
        and subscription["attributes"]["status"] == "cancelled"
    ):
        subscription_manager.clear_staged_downgrade(subscription_metadata["entity_id"])

    new_variant_id = str(subscription["attributes"]["variant_id"])
    existing_variant_id = existing_subscription.variant_id

    new_subscription_terms = app_config["variant_id_to_pricing_data"][new_variant_id]

    if new_variant_id != existing_variant_id:
        # Update the recorded subscription to match the variant from Lemonsqueezy
        subscription_manager.update_subscription_immediately(
            subscription_metadata["entity_id"],
            new_subscription_terms["plan"],
            new_subscription_terms["period"],
            new_variant_id=new_variant_id,
        )

        if _did_billing_boundary_change(
            existing_subscription.billing_date, subscription["attributes"]["renews_at"]
        ):
            logger.info(
                "Billing boundary changed for %s; reaggregating usage",
                subscription_metadata["entity_id"],
            )
            update_usage_period_event: UpdateEntityStartDateEvent = {
                "event_type": EventType.UPDATE_ENTITY_START_DATE,
                "payload": {
                    "date": subscription["attributes"]["renews_at"],
                    "entity_id": subscription_metadata["entity_id"],
                },
            }
            event_manager.run_event(
                subscription_metadata["entity_id"],
                update_usage_period_event,
                retry_config={"max_retries": 3},
            )

    logger.warning("Updating general subscription info")
    subscription_manager.update_subscription_data(
        subscription["id"],
        card_brand=subscription["attributes"]["card_brand"],
        card_last4=subscription["attributes"]["card_last_four"],
        external_status=new_status,
        period_end_date=subscription["attributes"]["renews_at"],
    )
    lemonsqueezy_adapter.clear_cached_update_payment_method_url(subscription["id"])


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
        event_manager.run_event(user_id, event, retry_config={"max_retries": 3})
    except Exception:
        logger.exception(
            "Failed to enqueue subscription expired event for user id %s; event payload %s",
            user_id,
            event,
        )


def _did_billing_boundary_change(
    existing_billing_iso_date: str, new_billing_iso_date: str
):
    existing_billing_date = get_datetime_from_iso_string(existing_billing_iso_date)
    new_billing_date = get_datetime_from_iso_string(new_billing_iso_date)

    return (
        existing_billing_date.second != new_billing_date.second
        or existing_billing_date.minute != new_billing_date.minute
        or existing_billing_date.hour != new_billing_date.hour
    )
