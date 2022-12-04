import logging
from typing import Any, Literal, Optional, TypedDict, cast

from payment.handler.types import RequestData
from shared.stripe import StripeManager
from shared.subscription import SubscriptionManager


logger = logging.getLogger(__name__)


class _Session(TypedDict):
    id: str
    object: Literal["checkout.session"]
    setup_intent: Optional[str]
    ...


class _SessionCompletedData(TypedDict):
    object: _Session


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
        # Critical TODO: Will this respond to events for Shreddit since it's in the same account?
        logger.warn(
            "Got a checkout session completed event that doesn't contain a setup intent"
        )
        return

    setup_intent = stripe_manager.get_setup_intent(setup_intent_id)

    subscription_id = setup_intent["metadata"]["subscription_id"]
    payment_method_id = setup_intent["payment_method"]

    stripe_manager.confirm_payment_method_change(subscription_id, payment_method_id)
