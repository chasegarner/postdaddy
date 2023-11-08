import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.stripe_types import Invoice, KnownBillingReason
from shared.subscription import SubscriptionManager
from shared.util import get_iso_time_string_from_epoch


class _InvoicePaidData(TypedDict):
    object: Invoice


class InvoicePaidEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _InvoicePaidData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["invoice.paid"]


logger = logging.getLogger(__name__)


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    event = cast(InvoicePaidEvent, raw_event)

    billing_reason = event["data"]["object"]["billing_reason"]

    if billing_reason == KnownBillingReason.SUBSCRIPTION_CREATED:
        logger.info("Received subscription invoice paid event; nothing to do")
    elif billing_reason in {
        KnownBillingReason.SUBSCRIPTION_CONTINUE,
        KnownBillingReason.SUBSCRIPTION_UPDATED,
    }:
        stripe_customer_id = event["data"]["object"]["customer"]
        stripe_subscription_id = event["data"]["object"]["subscription"]

        subscription_data = stripe_manager.get_subscription(stripe_subscription_id)
        subscription_end_date = subscription_data["current_period_end"]

        logger.info(
            "Received invoice paid method for stripe customer %s, subscription %s; updating subscription expiration date",
            stripe_customer_id,
            stripe_subscription_id,
        )
        subscription_manager.update_subscription_end_date(
            stripe_subscription_id,
            get_iso_time_string_from_epoch(subscription_end_date),
        )
    else:
        logger.error("Unhandled event %s", billing_reason)
