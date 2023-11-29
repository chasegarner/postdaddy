from contextlib import suppress
from datetime import timedelta
from http import HTTPStatus
import logging
from typing import Literal, cast

import httpx

from shared.date import get_iso_time_string_with_offset
from shared.lemonsqueezy.common import LemonsqueezyApiHeaders
from shared.lemonsqueezy.objects.customer import LemonsqueezyCustomerWithRelationships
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
from shared.lemonsqueezy.requests.update_subscription import (
    LemonsqueezyUpdateSubscriptionRequest,
    PauseOptions,
)
from shared.lemonsqueezy.responses.create_checkout import (
    LemonsqueezyCreateCheckoutResponse,
)
from shared.lemonsqueezy.responses.get_subscription import (
    LemonsqueezyGetSubscriptionResponse,
)

_LEMONSQUEEZY_CHECKOUTS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/checkouts"
_LEMONSQUEEZY_CUSTOMERS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/customers"
_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT = (
    "https://api.lemonsqueezy.com/v1/subscriptions"
)
_LEMONSQUEEZY_VARIANTS_API_ENDPOINT = "https://api.lemonsqueezy.com/v1/variants"


logger = logging.getLogger(__name__)


class LemonsqueezyAdapter:
    def __init__(self, *, api_key: str, store_id: str):
        headers: LemonsqueezyApiHeaders = {
            "accept": "application/vnd.api+json",
            "content-type": "application/vnd.api+json",
            "authorization": f"Bearer {api_key}",
        }
        self._api_headers = cast(dict[str, str], headers)
        self._store_id = store_id
        # TODO: For some reason, setting headers in the client doesn't work.
        # They still need to be set on each request.
        self._http_client = httpx.Client(headers=self._api_headers, timeout=5)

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
            headers=self._api_headers,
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
        custom_metadata: dict[str, str],
        email: str | None = None,
        success_redirect_url: str | None = None,
    ):
        request_data: LemonsqueezyCreateCheckoutRequest = {
            "data": {
                "type": "checkouts",
                "attributes": {
                    "checkout_data": {
                        "custom": custom_metadata,
                    },
                    "product_options": {
                        "enabled_variants": [variant_id]
                        if enabled_variants is None
                        else enabled_variants,
                    },
                    "expires_at": get_iso_time_string_with_offset(timedelta(days=1)),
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

        if email is not None and email.strip() != "":
            with suppress(KeyError):
                request_data["data"]["attributes"]["checkout_data"]["email"] = email

        if success_redirect_url is not None and success_redirect_url.strip() != "":
            logger.info(
                "Success redirect URL for checkout is: %s", success_redirect_url
            )
            with suppress(KeyError):
                request_data["data"]["attributes"]["product_options"][
                    "redirect_url"
                ] = success_redirect_url

        request = httpx.Request(
            "POST",
            f"{_LEMONSQUEEZY_CHECKOUTS_API_ENDPOINT}",
            json=request_data,
            headers=self._api_headers,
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

    def update_subscription(
        self,
        subscription_id: str,
        *,
        new_variant_id: int | None = None,
        billing_anchor: int | None = None,
        invoice_immediately: bool | None = None,
        disable_prorations: bool | None = None,
        pause_options: PauseOptions | None = None,
    ):
        request_data: LemonsqueezyUpdateSubscriptionRequest = {
            "data": {"type": "subscriptions", "id": subscription_id, "attributes": {}}
        }

        if new_variant_id is not None:
            request_data["data"]["attributes"]["variant_id"] = new_variant_id

        if billing_anchor is not None:
            request_data["data"]["attributes"]["billing_anchor"] = billing_anchor

        if invoice_immediately is not None:
            request_data["data"]["attributes"][
                "invoice_immediately"
            ] = invoice_immediately

        if disable_prorations is not None:
            request_data["data"]["attributes"][
                "disable_prorations"
            ] = disable_prorations

        if pause_options is not None:
            if pause_options["type"] == "unpause":
                request_data["data"]["attributes"]["pause"] = None
            else:
                request_data["data"]["attributes"]["pause"] = {
                    "mode": pause_options["mode"]
                }
                if pause_options["resumes_at"] is not None:
                    request_data["data"]["attributes"]["pause"][
                        "resumes_at"
                    ] = pause_options["resumes_at"]

        logger.warning(
            "Sending an update subscription request to Lemonsqueezy; %s", request_data
        )

        request = httpx.Request(
            "PATCH",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            json=request_data,
            headers=self._api_headers,
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezyGetSubscriptionResponse = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data["data"]

    def cancel_subscription(self, subscription_id: str):
        request = httpx.Request(
            "DELETE",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            headers=self._api_headers,
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezyGetSubscriptionResponse = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data["data"]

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
            headers=self._api_headers,
            json=request_data,
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezyGetSubscriptionResponse = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data["data"]

    def get_subscription(self, subscription_id: str):
        request = httpx.Request(
            "GET",
            f"{_LEMONSQUEEZY_SUBSCRIPTIONS_API_ENDPOINT}/{subscription_id}",
            headers=self._api_headers,
        )

        response = self._make_api_call(request)

        try:
            subscription_data: LemonsqueezyGetSubscriptionResponse = response.json()
        except ValueError:
            raise LemonsqueezyAssertionError

        return subscription_data["data"]

    def get_price_data_for_variant(self, variant_id: str):
        request = httpx.Request(
            "GET",
            f"{_LEMONSQUEEZY_VARIANTS_API_ENDPOINT}/{variant_id}?include=price-model",
            headers=self._api_headers,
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

        if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
            logger.error(
                "Encountered a %s error in a Lemonsqueezy API call: %s %s; response: %s",
                response.status_code,
                request.method,
                request.url,
                response.text,
            )
            raise LemonsqueezyResponseServerError
        elif response.status_code == HTTPStatus.NOT_FOUND:
            logger.error(
                "Encountered a %s error in a Lemonsqueezy API call: %s %s; response: %s",
                response.status_code,
                request.method,
                request.url,
                response.text,
            )
            raise LemonsqueezyDataNotFoundError
        elif response.status_code >= HTTPStatus.MULTIPLE_CHOICES:
            logger.error(
                "Encountered a %s error in a Lemonsqueezy API call: %s %s; response: %s",
                response.status_code,
                request.method,
                request.url,
                response.text,
            )
            raise LemonsqueezyResponseClientError

        return response


class LemonsqueezyApiError(Exception):
    pass


class LemonsqueezyTimeoutError(LemonsqueezyApiError):
    pass


class LemonsqueezyRequestError(LemonsqueezyApiError):
    pass


class LemonsqueezyAssertionError(Exception):
    pass


class LemonsqueezyResponseError(LemonsqueezyApiError):
    pass


class LemonsqueezyResponseClientError(LemonsqueezyResponseError):
    pass


class LemonsqueezyDataNotFoundError(LemonsqueezyResponseClientError):
    pass


class LemonsqueezyResponseServerError(LemonsqueezyResponseError):
    pass
