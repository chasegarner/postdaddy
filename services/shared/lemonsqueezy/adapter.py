from collections.abc import Mapping
from typing import Literal, TypedDict, cast

import httpx

from shared.config import PaymentPeriod, PricingCategories
from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.common import LemonsqueezyApiHeaders
from shared.lemonsqueezy.objects.customer import LemonsqueezyCustomerWithRelationships
from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)
from shared.lemonsqueezy.objects.variant import LemonsqueezyVariantWithPriceModel
from shared.lemonsqueezy.requests.cancel_subscription import (
    LemonsqueezyResumeSubscriptionRequest,
)
from shared.lemonsqueezy.requests.create_checkout import (
    LemonsqueezyCreateCheckoutRequest,
)
from shared.lemonsqueezy.requests.update_customer import (
    LemonsqueezyUpdateCustomerRequest,
)
from shared.lemonsqueezy.responses.create_checkout import (
    LemonsqueezyCreateCheckoutResponse,
)

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "customer"


class PostDaddySubscriptionMetadata(TypedDict):
    user_id: str
    plan: str  # TODO: Stronger type
    period: PaymentPeriod
    # pricing_tier: str | None
    category: PricingCategories
    comp: bool


class LemonsqueezyKeys(TypedDict):
    api_key: str
    signing_secret: str


class _CustomerRow(TypedDict):
    id: str
    sk: Literal["customer"]
    type_id: str


_LEMONSQUEEZY_CHECKOUTS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/checkouts"
_LEMONSQUEEZY_CUSTOMERS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/customers"
_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT = (
    "https://api.lemonsqueezy.com/v1/subscriptions"
)
_LEMONSQUEEZY_VARIANTS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/variants"


class LemonsqueezyAdapter:
    def __init__(self, api_key: str, store_id: str):
        self._api_headers: LemonsqueezyApiHeaders = {
            "accept": "application/vnd.api+json",
            "content-type": "application/vnd.api+json",
            "authorization": f"Bearer {api_key}",
        }
        self._store_id = store_id
        # TODO: For some reason, setting headers in the client doesn't work.
        # They still need to be set on each request.
        self._http_client = httpx.Client(
            headers=cast(Mapping[str, str], self._api_headers), timeout=5
        )

    def update_customer(
        self,
        customer_id: str,
        *,
        name: str | None = None,
        email: str | None = None,
        city: str | None = None,
        region: str | None = None,
        country: str | None = None,
        status: Literal["archived"] | None = None,
    ):
        request_data: LemonsqueezyUpdateCustomerRequest = {
            "data": {"type": "customers", "id": customer_id, "attributes": {}}
        }

        if name is not None:
            request_data["data"]["attributes"]["name"] = name

        if email is not None:
            request_data["data"]["attributes"]["email"] = email

        if city is not None:
            request_data["data"]["attributes"]["city"] = city

        if region is not None:
            request_data["data"]["attributes"]["region"] = region

        if country is not None:
            request_data["data"]["attributes"]["country"] = country

        if status is not None:
            request_data["data"]["attributes"]["status"] = status

        request = httpx.Request(
            "PATCH",
            f"{_LEMONSQUEEZY_CUSTOMERS_API_ENDPOINT}/{customer_id}",
            json=request_data,
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)

        try:
            customer_data: LemonsqueezyCustomerWithRelationships = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        return customer_data

    def create_subscription_checkout(
        self,
        variant_id: int,
        *,
        enabled_variants: list[int] | None = None,
        success_redirect_url: str,
        custom_metadata: dict[str, str],
    ):
        request_data: LemonsqueezyCreateCheckoutRequest = {
            "data": {
                "type": "checkouts",
                "attributes": {
                    "checkout_data": {
                        "custom": custom_metadata,
                    },
                    "product_options": {
                        "redirect_url": success_redirect_url,
                        "enabled_variants": [variant_id]
                        if enabled_variants is None
                        else enabled_variants,
                    },
                    "expires_at": "get_iso_time_string_with_seconds_offset(86_400)",
                },
                "relationships": {
                    "store": {
                        "data": {
                            "id": self._store_id,
                            "type": "stores",
                        }
                    },
                    "variant": {"data": {"id": str(variant_id), "type": "variants"}},
                },
            }
        }

        request = httpx.Request(
            "POST",
            f"{_LEMONSQUEEZY_CHECKOUTS_API_ENDPOINT}",
            json=request_data,
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)

        try:
            new_checkout_data: LemonsqueezyCreateCheckoutResponse = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        try:
            return new_checkout_data["data"]["attributes"]["url"]
        except (AttributeError, KeyError, ValueError):
            raise LemonsqueezyAssertionError

    def cancel_subscription(self, subscription_id: str):
        request = httpx.Request(
            "DELETE",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezySubscriptionWithRelationships = (
                response.json()
            )
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data

    def resume_subscription(self, subscription_id: str):
        request_data: LemonsqueezyResumeSubscriptionRequest = {
            "data": {
                "type": "subscriptions",
                "id": subscription_id,
                "attributes": {"cancelled": False},
            }
        }

        request = httpx.Request(
            "PATCH",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            headers=cast(Mapping[str, str], self._api_headers),
            json=request_data,
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezySubscriptionWithRelationships = (
                response.json()
            )
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data

    def get_subscription(self, subscription_id: str):
        request = httpx.Request(
            "GET",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezySubscriptionWithRelationships = (
                response.json()
            )
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data

    def get_price_data_for_variant(self, variant_id: str):
        request = httpx.Request(
            "GET",
            f"{_LEMONSQUEEZY_VARIANTS_API_ENDPOINT}/{variant_id}?include=price-model",
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)

        try:
            variant_data: LemonsqueezyVariantWithPriceModel = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        try:
            return variant_data["included"][0]
        except (IndexError, KeyError):
            raise LemonsqueezyAssertionError

    def _make_api_call(self, request: httpx.Request) -> httpx.Response:
        try:
            response = self._http_client.send(request)
        except httpx.TimeoutException:
            raise LemonsqueezyTimeoutError
        except httpx.HTTPError:
            raise LemonsqueezyRequestError
        except httpx.InvalidURL:
            raise LemonsqueezyAssertionError

        if response.status_code >= 500:
            raise LemonsqueezyResponseServerError
        elif response.status_code >= 300:
            raise LemonsqueezyResponseClientError

        return response


class LemonsqueezyApiError(Exception):
    pass


class LemonsqueezyTimeoutError(LemonsqueezyApiError):
    pass


class LemonsqueezyRequestError(LemonsqueezyApiError):
    pass


class LemonsqueezyAssertionError(LemonsqueezyApiError):
    pass


class LemonsqueezyResponseError(LemonsqueezyApiError):
    pass


class LemonsqueezyResponseClientError(LemonsqueezyResponseError):
    pass


class LemonsqueezyResponseServerError(LemonsqueezyResponseError):
    pass


class _LemonsqueezyCachedUpdatePaymentMethodRow(TypedDict):
    pass


class HighLevelLemonsqueezyAdapter:
    def __init__(
        self,
        lemonsqueezy_adapter: LemonsqueezyAdapter,
        subscription_table_adapter: DynamoAdapter,
    ):
        self._lemonsqueezy = lemonsqueezy_adapter
        self._subscription_table_adapter = subscription_table_adapter

    def create_customer(self, user_id: str, customer_id: str):
        customer_row: _CustomerRow = {
            _PARTITION_KEY_NAME: user_id,
            _SORT_KEY_NAME: _CUSTOMER_KEY,
            "type_id": customer_id,
        }
        self._subscription_table_adapter.write(customer_row)

    def get_customer_id_for_user(self, user_id: str):
        raw_customer_row = self._subscription_table_adapter.read(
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
        except LemonsqueezyApiError:
            # TODO: Handle exceptions
            pass

    def create_checkout_for_subscription_variant(
        self, subscription_metadata: PostDaddySubscriptionMetadata
    ):
        pass

    def cancel_subscription(self, user_id: str):
        pass

    def resume_subscription(self, user_id: str):
        pass

    def generate_update_payment_method_url(self, user_id: str):
        pass
