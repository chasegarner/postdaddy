import base64
import itertools
import json
import logging
from typing import Any, TypedDict, cast

import pytz
import stripe
from trycast import trycast  # type: ignore

from shared.config import PriceLookupKeys, PricingModel, RootConfig, Sale
from shared.model import StripeKeys
from shared.secret import get_typed_secret
from shared.util import convert_simple_date_to_datetime, require


_STRIPE_SECRET_NAME = require("STRIPE_SECRET_NAME")
_STRIPE_SECRET = get_typed_secret(_STRIPE_SECRET_NAME, StripeKeys)


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class ConfigValidationEvent(TypedDict):
    content: str
    uri: str  # eg: codepipeline://AgentConfigurationPipeline
    applicationId: str  # eg: guvzhp7
    configurationProfileId: str  # eg: 4gfokpi
    configurationVersion: str  # UUID


def handler(event: ConfigValidationEvent, _context: Any):
    decoded_content = base64.b64decode(event["content"])
    logger.info("Decoded config is: %s", decoded_content)

    deserialized_config = json.loads(decoded_content)

    _validate_config(deserialized_config)


def _validate_config(raw_data: dict[str, Any]):
    # TODO: This validation might be a little too agressive (eg: extra values, enums, etc)
    instance = trycast(RootConfig, raw_data)
    if not instance:
        raise RuntimeError("Config doesn't match the schema")
    _validate_pricing_config(instance["pricing"])


def _validate_pricing_config(pricing_config: PricingModel):
    _validate_timezone(pricing_config["sale_timezone"])
    _validate_price_ids_in_stripe(pricing_config)
    _validate_date_ranges(pricing_config["sales"])


def _validate_timezone(timezone: str):
    if timezone not in pytz.all_timezones_set:
        raise RuntimeError(f'Invalid timezone: "{timezone}"')


def _validate_price_ids_in_stripe(pricing_config: PricingModel):
    price_ids = list(_collect_all_price_ids(pricing_config))

    # We split this in 10s because Stripe can't handle more than 10 lookup keys per request
    # This might be because the default limit size is 10? But it can be changed
    for sublist in _make_chunks(price_ids, 10):
        response = stripe.Price.list(
            lookup_keys=sublist, api_key=_STRIPE_SECRET["secret_key"]
        )
        if len(response["data"]) != len(sublist):
            raise RuntimeError(
                "One or more price IDs listed in config don't exist in Stripe"
            )


def _collect_all_price_ids(pricing_config: PricingModel):
    price_set: set[str] = set()
    _append_prices(price_set, pricing_config["default_prices"])
    for sale in pricing_config["sales"]:
        _append_prices(price_set, sale["prices"])
    return price_set


def _append_prices(price_set: set[str], prices: PriceLookupKeys):
    for price in itertools.chain(prices["annual"].values(), prices["monthly"].values()):
        price_set.add(cast(str, price))


def _validate_date_ranges(sales: list[Sale]):
    for sale in sales:
        _validate_date_range(sale["start_date"], sale["end_date"])


def _validate_date_range(start_date_str: str, end_date_str: str):
    try:
        start_date = convert_simple_date_to_datetime(start_date_str)
    except Exception as e:
        raise RuntimeError(f"Invalid start date string [{start_date_str}] found: {e}")

    try:
        end_date = convert_simple_date_to_datetime(end_date_str)
    except Exception as e:
        raise RuntimeError(f"Invalid end date string [{end_date_str}] found: {e}")

    if start_date > end_date:
        raise RuntimeError(
            f"Start date [{start_date_str}] is greater than end date [{end_date_str}]"
        )


def _make_chunks(data: list[Any], size: int):
    for i in range(0, len(data), size):
        yield data[i : i + size]
