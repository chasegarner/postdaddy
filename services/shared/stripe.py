# pyright: reportUnknownMemberType=false

import logging
from typing import Any, Iterable, Literal, Optional, TypedDict, cast

from shared.dynamo import DynamoAdapter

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


class _SetupIntent(TypedDict):
    id: str
    object: Literal["setup_intent"]
    customer: str
    metadata: dict[str, Any]
    payment_method: str
    ...


class _Wallet(TypedDict):
    type: str


class _Card(TypedDict):
    brand: str
    checks: Any
    country: str
    exp_month: int
    exp_year: int
    fingerprint: str
    funding: str
    generated_from: Any
    last4: str
    networks: Any
    three_d_secure_usage: Any
    wallet: Optional[_Wallet]


class _PaymentMethod(TypedDict):
    id: str
    object: Literal["payment_method"]
    billing_details: Any
    customer: str
    metadata: dict[str, Any]
    type: str
    card: Optional[_Card]


_CUSTOMER_KEY = "stripe_customer"


class CustomerRow(TypedDict):
    id: str
    composite_key: Literal["stripe_customer"]
    stripe_id: str


class StripeSynchronizationError(Exception):
    pass


logger = logging.getLogger(__name__)


class StripeManager:
    def __init__(self, keys: StripeKeys, table_adapter: DynamoAdapter):
        self._keys = keys
        self._table_adapter = table_adapter

    def get_stripe_id_for_user(self, user_id: str, email_address: str):
        customer_row = self._get_stripe_info_for_user(user_id)
        if customer_row:
            return customer_row["stripe_id"]
        customer = self._create_customer(
            metadata={"user_id": user_id}, email_address=email_address
        )
        self._table_adapter.write(
            {"id": user_id, "composite_key": _CUSTOMER_KEY, "stripe_id": customer}
        )
        return customer

    def _get_stripe_info_for_user(self, user_id: str):
        data = self._table_adapter.read(
            {"name": "id", "value": user_id},
            {"name": "composite_key", "value": _CUSTOMER_KEY},
        )
        return cast(Optional[CustomerRow], data)

    def delete_stripe_customer(self, customer_id: str):
        customer_row = self._get_customer_row_from_stripe_id(customer_id)
        self._table_adapter.delete(
            {"name": "id", "value": customer_row["id"]},
            {"name": "composite_key", "value": _CUSTOMER_KEY},
        )

    def _get_customer_row_from_stripe_id(self, customer_id: str):
        customer = self._table_adapter.read_from_index(
            index_name="ByStripeId",
            partition_key={"name": "stripe_id", "value": customer_id},
            sort_key={"name": "composite_key", "value": _CUSTOMER_KEY},
            type_=CustomerRow,
        )
        if not customer:
            raise StripeSynchronizationError(
                f'Could not find a customer row for customer id: "{customer_id}"'
            )
        return customer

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

    def _create_customer(
        self,
        *,
        email_address: Optional[str] = None,
        metadata: Optional[dict[str, str]] = None,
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
            payment_settings={"save_default_payment_method": "on_subscription"},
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
        subscription_id: str,
        new_price_id: str,
        metadata_to_merge: Optional[dict[str, Any]] = None,
    ):
        if metadata_to_merge is None:
            metadata_to_merge = {}
        existing_subscription = stripe.Subscription.retrieve(subscription_id)
        stripe.Subscription.modify(
            subscription_id,
            cancel_at_period_end=False,
            proration_behavior="create_prorations",
            items=[
                {
                    "id": existing_subscription["items"]["data"][0].id,
                    "price": new_price_id,
                    "metadata": {
                        **existing_subscription["metadata"],
                        **metadata_to_merge,
                    },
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

    def get_payment_method(self, payment_method_id: str):
        return cast(
            _PaymentMethod,
            stripe.PaymentMethod.retrieve(
                payment_method_id, api_key=self._keys["secret_key"]
            ),
        )

    def remove_payment_method(self, pm_id: str):
        stripe.PaymentMethod.detach(
            stripe.PaymentMethod(pm_id, api_key=self._keys["secret_key"]),
        )

    def construct_update_payment_method_session(
        self,
        *,
        customer_id: str,
        subscription_id: str,
        success_url: str,
        cancel_url: str,
    ) -> str:
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            mode="setup",
            customer=customer_id,
            setup_intent_data={
                "metadata": {
                    "subscription_id": subscription_id,
                },
            },
            api_key=self._keys["secret_key"],
            success_url=success_url,
            cancel_url=cancel_url,
        )
        return session.id  # type: ignore

    def get_setup_intent(self, setup_intent_id: str):
        setup_intent = stripe.SetupIntent.retrieve(
            setup_intent_id, api_key=self._keys["secret_key"]
        )
        return cast(_SetupIntent, setup_intent)

    def confirm_payment_method_change(
        self, subscription_id: str, new_payment_method_id: str
    ):
        stripe.Subscription.modify(
            subscription_id,
            default_payment_method=new_payment_method_id,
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
