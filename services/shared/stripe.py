# pyright: reportUnknownMemberType=false

import logging
from typing import Any, Iterable, Literal, Optional, TypedDict, cast

import stripe
from stripe import error as stripe_error


class StripeKeys(TypedDict):
    publishable_key: str
    secret_key: str
    webhook_signing_secret: str


class _RecurringResponse(TypedDict):
    aggregate_usage: Any
    interval: str
    interval_count: int
    trial_period_days: Optional[int]
    usage_type: str


class _PriceResponse(TypedDict):
    active: bool
    billing_scheme: str
    created: int
    currency: str
    custom_unit_amount: Optional[str]
    id: str
    livemode: bool
    lookup_key: str
    metadata: dict[str, str]
    nickname: Optional[str]
    object: str
    product: str
    recurring: _RecurringResponse
    tax_behavior: str
    tiers_mode: Optional[str]
    transform_quantity: Optional[int]
    type: str
    unit_amount: int
    unit_amount_decimal: str


class StripePriceResponse(TypedDict):
    data: list[_PriceResponse]
    has_more: bool
    object: str
    url: str


class StripeCustomerResponse(TypedDict):
    id: str
    object: Literal["customer"]
    address: Any
    balance: str
    created: int
    currency: str
    default_source: Any
    delinquent: bool
    description: str
    discount: Any
    email: Optional[str]
    invoice_prefix: str
    invoice_settings: Any
    livemode: bool
    metadata: dict[str, Any]
    name: Optional[str]
    next_invoice_sequence: int
    phone: Optional[str]
    preferred_locales: list[str]
    shipping: Any
    text_exempt: str
    test_clock: Any


logger = logging.getLogger(__name__)


class StripeManager:
    def __init__(self, keys: StripeKeys):
        self._keys = keys

    def get_prices_by_lookup_keys(self, keys: Iterable[object]):
        key_list = list(keys)
        prices: list[_PriceResponse] = []
        # We incur a performance penalty if the list of lookup keys > 10 since Stripe
        # cannot accept more than 10 per request.
        for sublist in _make_chunks(key_list, 10):
            prices.extend(self._get_price_chunk(sublist)["data"])
        return prices

    def _get_price_chunk(self, keys: list[str]):
        results = cast(
            StripePriceResponse,
            stripe.Price.list(
                lookup_keys=list(keys),
                type="recurring",
                active=True,
                api_key=self._keys["secret_key"],
            ),
        )
        return results

    def create_customer(
        self,
        *,
        email_address: Optional[str] = None,
        metadata: Optional[dict[str, str]] = None
    ):
        result = cast(
            StripeCustomerResponse,
            stripe.Customer.create(
                metadata=metadata, email=email_address, api_key=self._keys["secret_key"]
            ),
        )
        return result["id"]

    def create_subscription(
        self, customer_id: str, price_id: str, metadata: Optional[dict[str, Any]] = None
    ):
        subscription = stripe.Subscription.create(
            customer=customer_id,
            items=[
                {
                    "price": price_id,
                }
            ],
            payment_behavior="default_incomplete",
            expand=["latest_invoice.payment_intent"],
            metadata=metadata,
            # automatic_tax={"enabled": True},
            api_key=self._keys["secret_key"],
        )

        return {
            "subscription_id": cast(str, subscription.id),
            "client_secret": cast(
                str, subscription.latest_invoice.payment_intent.client_secret
            ),
        }

    def change_subscription(
        self,
        old_subscription: Any,
        new_price_id: str,
        metadata_to_merge: dict[str, Any],
    ):
        stripe.Subscription.modify(
            old_subscription.id,
            cancel_at_period_end=False,
            proration_behavior="create_prorations",
            items=[
                {
                    "id": old_subscription["items"]["data"][0].id,
                    "price": new_price_id,
                    "metadata": {**old_subscription["metadata"], **metadata_to_merge},
                }
            ],
        )

    def cancel_subscription_at_period_end(self, subscription_id: str):
        stripe.Subscription.modify(
            subscription_id,
            cancel_at_period_end=True,
            api_key=self._keys["secret_key"],
        )

    def undo_subscription_cancellation(self, subscription_id: str):
        stripe.Subscription.modify(
            subscription_id,
            cancel_at_period_end=False,
            api_key=self._keys["secret_key"],
        )

    def remove_payment_method(self, pm_id: str):
        stripe.PaymentMethod.detach(
            stripe.PaymentMethod(pm_id, api_key=self._keys["secret_key"]),
            api_key=self._keys["secret_key"],
        )

    def construct_event(self, event_body: str, signature_header: str):
        try:
            return stripe.Webhook.construct_event(
                event_body,
                signature_header,
                self._keys["webhook_signing_secret"],
                api_key=self._keys["secret_key"],
            )
        except stripe_error.SignatureVerificationError:
            # TODO: Send notification here OR metric
            # Also, idk if the default exception type prints out the body and secret, so I'll log it
            logger.exception("Failed to construct a webhook event")
            logger.error(event_body)
            logger.error(signature_header)
            raise RuntimeError("Webhook payload is invalid")


def _make_chunks(data: list[Any], size: int):
    for i in range(0, len(data), size):
        yield data[i : i + size]
