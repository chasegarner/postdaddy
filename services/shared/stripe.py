# pyright: reportUnknownMemberType=false

import logging
from typing import Any, Iterable, Optional, TypedDict, cast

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

    def construct_event(self, event_body: str, signature_header: str):
        try:
            return stripe.Webhook.construct_event(
                event_body, signature_header, self._keys["webhook_signing_secret"]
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
