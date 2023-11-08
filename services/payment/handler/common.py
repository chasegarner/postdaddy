import logging

from shared.alerts import send_notification
from shared.event_manager import EventManager
from shared.events.account import SubscriptionCreatedEvent
from shared.events.model import EventType
from shared.marketing.model import MarketingTier
from shared.stripe import StripeManager
from shared.stripe_types import Subscription
from shared.subscription import SubscriptionManager
from shared.util import get_iso_time_string, get_iso_time_string_from_epoch

logger = logging.getLogger(__name__)


def provision_subscription(
    subscription: Subscription,
    subscription_manager: SubscriptionManager,
    event_manager: EventManager,
):
    subscription_metadata = subscription["metadata"]
    user_id = subscription_metadata["user_id"]
    email_address = subscription_metadata.get("email_address", "email unavailable")

    logger.info("Provisioning subscription for user %s", user_id)

    price_metadata = subscription["plan"]["metadata"]

    event: SubscriptionCreatedEvent = {
        "event_type": EventType.SUBSCRIPTION_CREATED,
        "payload": {
            "new_tier": MarketingTier.PERSONAL,
            "plan": price_metadata["plan"],
            "period": price_metadata["period"],
            "category": "personal",
            "tier": price_metadata.get("pricing_tier"),
            "timestamp": get_iso_time_string(),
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
        product_id="",
        variant_id="",
        plan=price_metadata["plan"],
        period=price_metadata["period"],
        start_date=get_iso_time_string_from_epoch(subscription["current_period_start"]),
        period_end_date=get_iso_time_string_from_epoch(
            subscription["current_period_end"]
        ),
        pricing_tier=price_metadata.get("pricing_tier"),
        comp=subscription["items"]["data"][0]["price"]["unit_amount"] == 0,
        external_status="active",
    )

    period = "annual" if price_metadata["period"] == "annual" else "monthly"

    send_notification(
        f"New {period} {price_metadata['plan']} subscription created for {user_id} ({email_address})"
    )


def update_cached_card_info_with_ids(
    subscription_id: str,
    payment_method_id: str | None,
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    if not payment_method_id:
        logger.info("New payment method is empty")
        return

    payment_method = stripe_manager.get_payment_method(payment_method_id)
    if card := payment_method.get("card"):
        # wallet = card.get("wallet")
        subscription_manager.update_subscription_card_info(
            subscription_id,
            brand=card["brand"],
            last4=card["last4"],
            # expiry_month=card["exp_month"],
            # expiry_year=card["exp_year"],
            # country=card["country"],
            # wallet_type=wallet["type"] if wallet else None,
            update_payment_method_url="",
        )


def update_cached_card_info(
    subscription: Subscription,
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    return update_cached_card_info_with_ids(
        subscription["id"],
        subscription["default_payment_method"],
        subscription_manager,
        stripe_manager,
    )
