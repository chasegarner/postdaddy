from collections.abc import Iterable
from datetime import timedelta
from decimal import Decimal
import hashlib
import json
from typing import Literal, NotRequired, TypedDict, cast

from shared.config import PricingCategories
from shared.date import get_epoch_with_offset
from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.base import (
    LemonsqueezyAdapter,
    LemonsqueezyApiError,
    LemonsqueezyAssertionError,
    LemonsqueezyDataNotFoundError,
    LemonsqueezyResponseClientError,
)

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "customer"
_SUBSCRIPTION_PRICE_PARTITION_KEY_VALUE = "ls_subscription-price"
_UPDATE_SUBSCRIPTION_PAYMENT_METHOD_SORT_KEY_VALUE = "ls_update-payment-method"


class PostDaddySubscriptionMetadata(TypedDict):
    entity_id: str
    category: PricingCategories
    eligible_for_referral: NotRequired[Literal["true", "false"]]


class LemonsqueezyKeys(TypedDict):
    api_key: str
    signing_secret: str
    store_id: str


class _CustomerRow(TypedDict):
    id: str
    sk: Literal["customer"]
    type_id: str


class _LemonsqueezyCachedUpdatePaymentMethodRow(TypedDict):
    id: str
    sk: Literal["ls_update-payment-method"]
    url: str
    ttl: int | Decimal


class _LemonsqueezyCachedPriceData(TypedDict):
    id: Literal["ls_subscription-price"]
    sk: str
    unit_amount: int | Decimal


class _SimplePrice(TypedDict):
    id: str
    amount: int
    currency: Literal["usd"]


class _CachedLemonsqueezySubscriptionLinkRow(TypedDict):
    id: str
    sk: str
    url: str
    ttl: int


class HighLevelLemonsqueezyAdapter:
    def __init__(
        self,
        lemonsqueezy_adapter: LemonsqueezyAdapter,
        data_table_adapter: DynamoAdapter,
    ):
        self._lemonsqueezy = lemonsqueezy_adapter
        # Should be the subscriptions table
        self._data_table_adapter = data_table_adapter
        self._simple_price_by_variant_id: dict[str, _SimplePrice] = {}

    def create_customer(self, user_id: str, customer_id: str):
        customer_row: _CustomerRow = {
            _PARTITION_KEY_NAME: user_id,
            _SORT_KEY_NAME: _CUSTOMER_KEY,
            "type_id": customer_id,
        }
        self._data_table_adapter.write(customer_row)

    def get_customer_id_for_user(self, user_id: str):
        raw_customer_row = self._data_table_adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": user_id},
            {"name": _SORT_KEY_NAME, "value": _CUSTOMER_KEY},
        )
        customer_row = cast(_CustomerRow | None, raw_customer_row)

        return customer_row["type_id"] if customer_row else None

    def update_customer_email_address_if_exists(self, user_id: str, email_address: str):
        customer_id = self.get_customer_id_for_user(user_id)
        if not customer_id:
            return
        try:
            self._lemonsqueezy.update_customer(customer_id, email=email_address)
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def create_checkout_for_subscription_variant(
        self,
        *,
        entity_id: str,
        variant_id: str,
        subscription_metadata: PostDaddySubscriptionMetadata,
        email: str,
        success_redirect_url: str,
    ):
        if cached_url := self._get_cached_subscription_url(
            entity_id, email, variant_id, subscription_metadata
        ):
            return cached_url

        variant_id_int = int(variant_id)
        try:
            checkout_url = self._lemonsqueezy.create_subscription_checkout(
                variant_id_int,
                enabled_variants=[variant_id_int],
                custom_metadata=cast(dict[str, str], subscription_metadata),
                email=email,
                success_redirect_url=success_redirect_url,
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e
        self._write_cached_subscription_url(
            entity_id, email, variant_id, subscription_metadata, checkout_url
        )
        return checkout_url

    def _get_cached_subscription_url(
        self,
        entity_id: str,
        email: str,
        variant_id: str,
        subscription_metadata: PostDaddySubscriptionMetadata,
    ):
        metadata_hash = _get_metadata_hash(subscription_metadata)
        cached_link = self._data_table_adapter.read_typed(
            keys={
                _PARTITION_KEY_NAME: entity_id,
                _SORT_KEY_NAME: f"{variant_id}_{email}_{metadata_hash}",
            },
            type_=_CachedLemonsqueezySubscriptionLinkRow,
        )
        return cached_link["url"] if cached_link else None

    def _write_cached_subscription_url(
        self,
        entity_id: str,
        email: str,
        variant_id: str,
        subscription_metadata: PostDaddySubscriptionMetadata,
        url: str,
    ):
        metadata_hash = _get_metadata_hash(subscription_metadata)
        record: _CachedLemonsqueezySubscriptionLinkRow = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: f"{variant_id}_{email}_{metadata_hash}",
            # Lemonsqueezy invalidates the URL after 24 hours, so 12 gives plenty of time for the TTL to expire the row
            "ttl": get_epoch_with_offset(timedelta(hours=12)),
            "url": url,
        }
        self._data_table_adapter.write(record)

    def upgrade_subscription(self, subscription_id: str, new_variant_id: str):
        try:
            self._lemonsqueezy.update_subscription(
                subscription_id,
                new_variant_id=int(new_variant_id),
                disable_prorations=False,
                invoice_immediately=True,
                canceled=False,
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def downgrade_subscription(self, subscription_id: str, new_variant_id: str):
        try:
            self._lemonsqueezy.update_subscription(
                subscription_id,
                new_variant_id=int(new_variant_id),
                disable_prorations=True,
                invoice_immediately=True,
                canceled=False,
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def cancel_subscription(self, subscription_id: str):
        try:
            self._lemonsqueezy.update_subscription(subscription_id, canceled=True)
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def resume_subscription(self, subscription_id: str):
        try:
            self._lemonsqueezy.update_subscription(subscription_id, canceled=False)
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def pause_subscription(
        self,
        subscription_id: str,
        *,
        mode: Literal["free", "void"],
        resumes_at: str | None,
    ):
        try:
            self._lemonsqueezy.update_subscription(
                subscription_id,
                pause_options={
                    "type": "pause",
                    "mode": mode,
                    "resumes_at": resumes_at,
                },
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def unpause_subscription(self, subscription_id: str):
        try:
            self._lemonsqueezy.update_subscription(
                subscription_id,
                pause_options={
                    "type": "unpause",
                },
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

    def get_update_payment_method_url(self, subscription_id: str) -> str:
        if cached_url := self._get_cached_update_payment_method_url(subscription_id):
            return cached_url

        try:
            latest_subscription_data = self._lemonsqueezy.get_subscription(
                subscription_id
            )
        except (LemonsqueezyAssertionError, LemonsqueezyResponseClientError) as e:
            raise PaymentOperationInternalError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e

        latest_update_payment_method_url = latest_subscription_data["attributes"][
            "urls"
        ]["update_payment_method"]

        self._write_cached_update_payment_method_url(
            subscription_id, latest_update_payment_method_url
        )
        return latest_update_payment_method_url

    def _get_cached_update_payment_method_url(self, subscription_id: str):
        cached_update_payment_method_row = self._data_table_adapter.read_typed(
            {
                _PARTITION_KEY_NAME: subscription_id,
                _SORT_KEY_NAME: _UPDATE_SUBSCRIPTION_PAYMENT_METHOD_SORT_KEY_VALUE,
            },
            _LemonsqueezyCachedUpdatePaymentMethodRow,
        )

        return (
            cached_update_payment_method_row["url"]
            if cached_update_payment_method_row
            else None
        )

    def _write_cached_update_payment_method_url(self, subscription_id: str, url: str):
        new_cached_update_payment_method_row: (
            _LemonsqueezyCachedUpdatePaymentMethodRow
        ) = {
            _PARTITION_KEY_NAME: subscription_id,
            _SORT_KEY_NAME: _UPDATE_SUBSCRIPTION_PAYMENT_METHOD_SORT_KEY_VALUE,
            "url": url,
            # Lemonsqueezy invalidates the URL after 24 hours, so 12 gives plenty of time for the TTL to expire the row
            "ttl": get_epoch_with_offset(timedelta(hours=12)),
        }

        self._data_table_adapter.write(new_cached_update_payment_method_row)

    def clear_cached_update_payment_method_url(self, subscription_id: str):
        self._data_table_adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": subscription_id},
            {
                "name": _SORT_KEY_NAME,
                "value": _UPDATE_SUBSCRIPTION_PAYMENT_METHOD_SORT_KEY_VALUE,
            },
        )

    def get_price_by_variant_id(self, variant_id: str) -> _SimplePrice:
        if locally_cached_price := self._simple_price_by_variant_id.get(variant_id):
            return locally_cached_price

        cached_price_row = self._data_table_adapter.read_typed(
            {
                _PARTITION_KEY_NAME: _SUBSCRIPTION_PRICE_PARTITION_KEY_VALUE,
                _SORT_KEY_NAME: variant_id,
            },
            _LemonsqueezyCachedPriceData,
        )

        unit_amount = (
            int(cached_price_row["unit_amount"])
            if cached_price_row
            else self._get_unit_amount_by_variant_id_and_cache(variant_id)
        )

        price: _SimplePrice = {
            "id": variant_id,
            "amount": unit_amount,
            "currency": "usd",
        }
        self._simple_price_by_variant_id[variant_id] = price

        return price

    def _get_unit_amount_by_variant_id_and_cache(self, variant_id: str):
        try:
            price_data = self._lemonsqueezy.get_price_data_for_variant(variant_id)
        except LemonsqueezyDataNotFoundError as e:
            raise PriceVariantNotFoundError from e
        except LemonsqueezyApiError as e:
            raise PaymentServiceUnavailableError from e
        except LemonsqueezyAssertionError as e:
            raise PaymentOperationInternalError from e

        unit_amount = price_data["attributes"]["unit_price"]

        new_cached_price_row: _LemonsqueezyCachedPriceData = {
            _PARTITION_KEY_NAME: _SUBSCRIPTION_PRICE_PARTITION_KEY_VALUE,
            _SORT_KEY_NAME: variant_id,
            "unit_amount": unit_amount,
        }

        self._data_table_adapter.write(new_cached_price_row)

        return unit_amount

    def get_prices_by_variant_ids(
        self, variant_ids: Iterable[str]
    ) -> dict[str, _SimplePrice]:
        variant_ids = list(variant_ids)

        local_cache_loaded_price_data: dict[str, _SimplePrice] = {}
        variant_ids_to_read_from_table: list[str] = []

        for variant_id in variant_ids:
            if variant_id in self._simple_price_by_variant_id:
                local_cache_loaded_price_data[
                    variant_id
                ] = self._simple_price_by_variant_id[variant_id]
            else:
                variant_ids_to_read_from_table.append(variant_id)

        price_table_entries = cast(
            list[_LemonsqueezyCachedPriceData],
            self._data_table_adapter.batch_read(
                [
                    {
                        _PARTITION_KEY_NAME: _SUBSCRIPTION_PRICE_PARTITION_KEY_VALUE,
                        _SORT_KEY_NAME: variant_id,
                    }
                    for variant_id in variant_ids_to_read_from_table
                ]
            ),
        )

        table_loaded_price_data: dict[str, _SimplePrice] = {
            price_item[_SORT_KEY_NAME]: {
                "id": price_item[_SORT_KEY_NAME],
                "amount": int(price_item["unit_amount"]),
                "currency": "usd",
            }
            for price_item in price_table_entries
        }

        known_price_data = {**local_cache_loaded_price_data, **table_loaded_price_data}

        for variant_id in variant_ids:
            if variant_id not in known_price_data:
                known_price_data[variant_id] = {
                    "id": variant_id,
                    "amount": self._get_unit_amount_by_variant_id_and_cache(variant_id),
                    "currency": "usd",
                }
            if variant_id not in self._simple_price_by_variant_id:
                self._simple_price_by_variant_id[variant_id] = known_price_data[
                    variant_id
                ]

        return known_price_data


class PaymentOperationError(Exception):
    pass


class PriceVariantNotFoundError(PaymentOperationError):
    pass


class PaymentServiceUnavailableError(PaymentOperationError):
    pass


class PaymentOperationInternalError(PaymentOperationError):
    pass


def _get_metadata_hash(metadata: PostDaddySubscriptionMetadata):
    metadata_str = json.dumps(metadata, sort_keys=True)
    return hashlib.sha256(metadata_str.encode()).hexdigest()
