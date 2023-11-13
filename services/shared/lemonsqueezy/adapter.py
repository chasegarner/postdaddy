from collections.abc import Mapping
from typing import Literal, TypedDict, cast

import httpx

from shared.config import PaymentPeriod, PricingCategories
from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.common import LemonsqueezyApiHeaders
from shared.lemonsqueezy.objects.customer import LemonsqueezyCustomerWithRelationships
from shared.lemonsqueezy.objects.variant import LemonsqueezyVariantWithPriceModel
from shared.lemonsqueezy.requests.update_customer import (
    LemonsqueezyUpdateCustomerRequest,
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


_LEMONSQUEEZY_CUSTOMERS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/customers"
_LEMONSQUEEZY_VARIANTS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/variants"


class LemonsqueezyAdapter:
    def __init__(self, api_key: str):
        self._api_headers: LemonsqueezyApiHeaders = {
            "accept": "application/vnd.api+json",
            "content-type": "application/vnd.api+json",
            "authorization": f"Bearer {api_key}",
        }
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
            "PATCH", f"{_LEMONSQUEEZY_CUSTOMERS_API_ENDPOINT}/{customer_id}"
        )

        response = self._make_api_call(request)
        customer_data: LemonsqueezyCustomerWithRelationships = response.json()

        return customer_data

    def create_subscription_checkout(
        self, variant_id: str, custom_metadata: Mapping[str, str]
    ):
        pass

    def get_price_data_for_variant(self, variant_id: str):
        request = httpx.Request(
            "GET",
            f"{_LEMONSQUEEZY_VARIANTS_API_ENDPOINT}/{variant_id}?include=price-model",
            headers=cast(Mapping[str, str], self._api_headers),
        )

        response = self._make_api_call(request)
        variant_data: LemonsqueezyVariantWithPriceModel = response.json()

        try:
            return variant_data["included"][0]
        except (IndexError, KeyError):
            raise LemonsqueezyAssertionError

    def _make_api_call(self, request: httpx.Request):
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
