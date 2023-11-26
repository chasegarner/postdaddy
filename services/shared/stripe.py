# pyright: reportUnknownMemberType=false

from collections.abc import Iterable
import contextlib
from datetime import timedelta
import logging
import time
from typing import Any, Literal, NotRequired, TypedDict, cast

import stripe
from stripe import error as stripe_error

from shared.config import PricingCategories
from shared.date import get_epoch_with_offset
from shared.dynamo import DynamoAdapter
from shared.error import PreconditionError
from shared.stripe_types import (
    Customer,
    Invoice,
    PaymentIntent,
    PaymentMethod,
    Price,
    SetupIntent,
    Subscription,
)


class StripeKeys(TypedDict):
    publishable_key: str
    secret_key: str
    webhook_signing_secret: str


class StripePriceResponse(TypedDict):
    data: list[Price]
    has_more: bool
    object: str
    url: str


_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "stripe_customer"


class _CustomerRow(TypedDict):
    id: str
    sk: Literal["stripe_customer"]
    type_id: str


class _IncompleteSubscriptionRow(TypedDict):
    id: str
    sk: Literal["stripe_incomplete_subscription"]
    stripe_id: str
    client_secret: str
    ttl: int


class _CreateSubscriptionResponse(TypedDict):
    subscription_id: str
    client_secret: NotRequired[str]


class StripeSynchronizationError(Exception):
    pass


logger = logging.getLogger(__name__)


class StripeManager:
    def __init__(self, keys: StripeKeys, table_adapter: DynamoAdapter):
        self._keys = keys
        self._table_adapter = table_adapter

    def get_stripe_id_for_user(
        self, user_id: str, email_address: str, billing_category: PricingCategories
    ):
        customer_row = self._get_stripe_info_for_user(user_id, billing_category)
        if customer_row:
            return customer_row["type_id"]
        customer = self._create_customer(
            metadata={"user_id": user_id, "category": billing_category},
            email_address=email_address,
        )
        self._table_adapter.write(
            {
                _PARTITION_KEY_NAME: f"{user_id}_{billing_category}",
                _SORT_KEY_NAME: _CUSTOMER_KEY,
                "stripe_id": customer,
            }
        )
        return customer

    def _get_stripe_info_for_user(
        self, user_id: str, billing_category: PricingCategories
    ):
        data = self._table_adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": f"{user_id}_{billing_category}"},
            {"name": _SORT_KEY_NAME, "value": _CUSTOMER_KEY},
        )
        return cast(_CustomerRow | None, data)

    def update_customer_email_address(
        self, user_id: str, email_address: str, billing_category: PricingCategories
    ):
        customer_row = self._get_stripe_info_for_user(user_id, billing_category)
        if customer_row is None:
            return
        with contextlib.suppress(Exception):
            stripe.Customer.modify(
                customer_row["type_id"],
                email=email_address,
                api_key=self._keys["secret_key"],
            )

    def delete_stripe_customer(self, customer_id: str):
        customer_row = self._get_customer_row_from_stripe_id(customer_id)
        self._table_adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": customer_row[_PARTITION_KEY_NAME]},
            {"name": _SORT_KEY_NAME, "value": _CUSTOMER_KEY},
        )

    def _get_customer_row_from_stripe_id(self, customer_id: str):
        customer = self._table_adapter.read_from_index(
            index_name="ByTypeId",
            partition_key={"name": "stripe_id", "value": customer_id},
            sort_key={"name": _SORT_KEY_NAME, "value": _CUSTOMER_KEY},
            type_=_CustomerRow,
        )
        if not customer:
            error_message = (
                f'Could not find a customer row for customer id: "{customer_id}"'
            )
            raise StripeSynchronizationError(error_message)
        return customer

    def get_price(self, price_id: str):
        return cast(
            Price, stripe.Price.retrieve(price_id, api_key=self._keys["secret_key"])
        )

    def get_prices_by_lookup_keys(self, keys: Iterable[object]):
        key_list = list(keys)
        prices: list[Price] = []
        # We incur a performance penalty if the list of lookup keys > 10 since Stripe
        # cannot accept more than 10 per request.
        for sublist in _make_chunks(key_list, 10):
            prices.extend(self._get_price_chunk(sublist)["data"])
        return prices

    def _get_price_chunk(self, keys: list[str]):
        return cast(
            StripePriceResponse,
            stripe.Price.list(
                lookup_keys=list(keys),
                type="recurring",
                active=True,
                api_key=self._keys["secret_key"],
            ),
        )

    def _create_customer(
        self,
        *,
        email_address: str | None = None,
        metadata: dict[str, str] | None = None,
    ):
        result = cast(
            Customer,
            stripe.Customer.create(
                metadata=metadata, email=email_address, api_key=self._keys["secret_key"]
            ),
        )
        return result[_PARTITION_KEY_NAME]

    def create_subscription(
        self, customer_id: str, price_id: str, metadata: dict[str, Any] | None = None
    ) -> _CreateSubscriptionResponse:
        incomplete_subscription_row: _IncompleteSubscriptionRow | None = (
            self._get_incomplete_subscription(customer_id, price_id)
        )
        if incomplete_subscription_row is None:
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
                payment_settings={
                    "payment_method_types": ["card"],
                    "save_default_payment_method": "on_subscription",
                },
                api_key=self._keys["secret_key"],
            )

            payment_intent = cast(Any, subscription.latest_invoice.payment_intent)

            if payment_intent is None:
                # Subscription is free, or a payment method is already associated with the account
                return {"subscription_id": cast(str, subscription.id)}

            incomplete_subscription_row = {
                "id": f"{customer_id}_{price_id}",
                "sk": "stripe_incomplete_subscription",
                "client_secret": cast(str, payment_intent.client_secret),
                "stripe_id": cast(str, subscription.id),
                "ttl": get_epoch_with_offset(timedelta(hours=20)),
            }

            self._table_adapter.write(incomplete_subscription_row)

        return {
            "subscription_id": incomplete_subscription_row["stripe_id"],
            "client_secret": incomplete_subscription_row["client_secret"],
        }

    def _get_incomplete_subscription(self, customer_id: str, price_id: str):
        result = self._table_adapter.read(
            {"name": "id", "value": f"{customer_id}_{price_id}"},
            {"name": "sk", "value": "stripe_incomplete_subscription"},
        )
        return cast(_IncompleteSubscriptionRow | None, result)

    def create_subsequent_subscription(
        self,
        customer_id: str,
        price_id: str,
        payment_method_id: str,
        metadata: dict[str, Any] | None = None,
    ):
        return stripe.Subscription.create(
            customer=customer_id,
            items=[
                {
                    "price": price_id,
                }
            ],
            payment_behavior="allow_incomplete",
            default_payment_method=payment_method_id,
            metadata=metadata,
            # automatic_tax={"enabled": True},
            payment_settings={
                "payment_method_types": ["card"],
                "save_default_payment_method": "on_subscription",
            },
            api_key=self._keys["secret_key"],
        )

    def delete_incomplete_subscription_reference(self, customer_id: str, price_id: str):
        self._table_adapter.delete(
            {"name": "id", "value": f"{customer_id}_{price_id}"},
            {"name": "sk", "value": "stripe_incomplete_subscription"},
        )

    def preview_proration(self, subscription_id: str, new_price_id: str):
        proration_date = int(time.time())
        existing_subscription = self.get_subscription(subscription_id)
        items = [
            {
                _PARTITION_KEY_NAME: existing_subscription["items"]["data"][0][
                    _PARTITION_KEY_NAME
                ],
                "price": new_price_id,
            }
        ]

        return cast(
            Invoice,
            stripe.Invoice.upcoming(
                customer=existing_subscription["customer"],
                subscription=existing_subscription[_PARTITION_KEY_NAME],
                subscription_items=items,
                subscription_proration_date=proration_date,
                api_key=self._keys["secret_key"],
            ),
        )

    def _get_payment_intent_from_invoice(self, invoice_id: str):
        invoice = cast(
            Invoice,
            stripe.Invoice.retrieve(
                invoice_id, expand=["payment_intent"], api_key=self._keys["secret_key"]
            ),
        )
        return cast(PaymentIntent, invoice["payment_intent"])

    def get_subscription(self, subscription_id: str):
        return cast(
            Subscription,
            stripe.Subscription.retrieve(
                subscription_id, api_key=self._keys["secret_key"]
            ),
        )

    def change_subscription(
        self,
        subscription_id: str,
        new_price_id: str,
        proration_date: int | None = None,
        metadata_to_merge: dict[str, Any] | None = None,
    ):
        if proration_date is None:
            proration_date = int(time.time())
        if metadata_to_merge is None:
            metadata_to_merge = {}
        existing_subscription = self.get_subscription(subscription_id)
        subscription = cast(
            Subscription,
            stripe.Subscription.modify(
                subscription_id,
                # cancel_at_period_end=False,
                payment_behavior="pending_if_incomplete",
                proration_behavior="always_invoice",
                proration_date=proration_date,
                items=[
                    {
                        _PARTITION_KEY_NAME: existing_subscription["items"]["data"][0][
                            _PARTITION_KEY_NAME
                        ],
                        "price": new_price_id,
                        # "metadata": {
                        #     **existing_subscription["metadata"],
                        #     **metadata_to_merge,
                        # },
                    }
                ],
                api_key=self._keys["secret_key"],
            ),
        )
        if subscription["pending_update"] is not None:
            new_invoice_id = subscription["latest_invoice"]
            if not new_invoice_id:
                logger.error(
                    "Subscription has a pending update but no new invoice; Stripe customer id: %s",
                    subscription["customer"],
                )
                error_message = "Subscription has a pending update but no new invoice"
                raise PreconditionError(error_message)
            logger.warning("Subscription has a pending update: %s", subscription)
            payment_intent = self._get_payment_intent_from_invoice(new_invoice_id)
            return payment_intent["client_secret"]
        return None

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
            PaymentMethod,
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
        return cast(SetupIntent, setup_intent)

    def confirm_payment_method_change(
        self, customer_id: str, subscription_id: str, new_payment_method_id: str
    ):
        all_payment_methods = stripe.PaymentMethod.list(
            customer=customer_id,
            api_key=self._keys["secret_key"],
        ).auto_paging_iter()

        for payment_method in all_payment_methods:
            if payment_method.id != new_payment_method_id:
                stripe.PaymentMethod.detach(
                    payment_method.id,
                    api_key=self._keys["secret_key"],
                )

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
            logger.exception("Failed to construct a webhook event")
            logger.error(event_body)
            logger.error(signature_header)
            error_message = "Webhook payload is invalid"
            raise RuntimeError(error_message)


def _make_chunks(data: list[Any], size: int):
    for i in range(0, len(data), size):
        yield data[i : i + size]
