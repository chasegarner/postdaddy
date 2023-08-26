import logging
from typing import Any, Literal, TypedDict, cast

from payment.handler.common import update_cached_card_info_with_ids
from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.stripe_types import Session
from shared.subscription import SubscriptionManager

logger = logging.getLogger(__name__)


class _SessionCompletedData(TypedDict):
    object: Session


class CheckoutSessionCompletedEvent(TypedDict):
    id: str
    object: Literal["event"]
    api_version: Literal["2020-08-27"]
    created: int
    data: _SessionCompletedData
    livemode: bool
    pending_webhooks: int
    request: RequestData
    type: Literal["checkout.session.completed"]


def handle(
    raw_event: dict[str, Any],
    subscription_manager: SubscriptionManager,
    stripe_manager: StripeManager,
):
    event = cast(CheckoutSessionCompletedEvent, raw_event)

    setup_intent_id = event["data"]["object"]["setup_intent"]

    if not setup_intent_id:
        logger.warning(
            "Got a checkout session completed event that doesn't contain a setup intent"
        )
        return

    setup_intent = stripe_manager.get_setup_intent(setup_intent_id)

    customer_id: str = setup_intent["customer"]
    subscription_id: str = setup_intent["metadata"]["subscription_id"]
    payment_method_id: str = setup_intent["payment_method"]

    stripe_manager.confirm_payment_method_change(
        customer_id, subscription_id, payment_method_id
    )

    update_cached_card_info_with_ids(
        subscription_id, payment_method_id, subscription_manager, stripe_manager
    )
