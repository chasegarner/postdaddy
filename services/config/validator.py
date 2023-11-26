import base64
import itertools
import json
import logging
from typing import Any, TypedDict, cast
import zoneinfo

import jsonschema
import jsonschema.exceptions

from config.schema import CONFIGURATION_SCHEMA
from shared.config import (
    AppConfig,
    MarketingConfig,
    PriceLookupKeys,
    PricingCategories,
    PricingCategory,
    PricingConfig,
    Sale,
)
from shared.date import convert_simple_date_to_datetime
from shared.dynamo import DynamoAdapter
from shared.environment import get_effective_application_stage_name, require
from shared.lemonsqueezy.base import LemonsqueezyAdapter
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, LemonsqueezyKeys
from shared.secret import get_typed_secret

_EFFECTIVE_STAGE = get_effective_application_stage_name()
_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")

_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)
_lemonsqueezy_adapter = HighLevelLemonsqueezyAdapter(
    LemonsqueezyAdapter(
        api_key=_lemonsqueezy_secret["api_key"],
        store_id=_lemonsqueezy_secret["store_id"],
    ),
    DynamoAdapter(_SUBSCRIPTION_TABLE_NAME),
)


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class ConfigValidationEvent(TypedDict):
    content: str
    uri: str  # eg: codepipeline://ConfigurationPipeline
    applicationId: str  # eg: guvzhp7
    configurationProfileId: str  # eg: 4gfokpi
    configurationVersion: str  # UUID


def handler(event: ConfigValidationEvent, _context: Any):
    decoded_content = base64.b64decode(event["content"])
    logger.info("Decoded config is: %s", decoded_content)

    deserialized_config = json.loads(decoded_content)

    _validate_config(deserialized_config)


def _validate_config(raw_data: dict[str, Any]):
    try:
        jsonschema.validate(raw_data, CONFIGURATION_SCHEMA)
    except jsonschema.exceptions.ValidationError:
        raise RuntimeError("Config doesn't match the schema")
    instance = cast(AppConfig, raw_data)
    _validate_pricing_config(instance["pricing"])
    _validate_marketing_config(instance["marketing"])


def _validate_pricing_config(pricing_config: PricingConfig):
    _validate_timezone(pricing_config["sale_timezone"])
    _validate_price_ids_in_stripe(pricing_config)

    # _validate_date_ranges(pricing_config["business"]["sales"])
    _validate_date_ranges(pricing_config["personal"]["sales"])

    _validate_plan_names_match_pricing_keys(pricing_config)
    _validate_sale_tier_prices_exist(pricing_config)


def _validate_timezone(timezone: str):
    if timezone not in zoneinfo.available_timezones():
        raise RuntimeError(f'Invalid timezone: "{timezone}"')


def _validate_price_ids_in_stripe(pricing_config: PricingConfig):
    price_ids = list(_collect_all_price_ids(pricing_config))

    prices = _lemonsqueezy_adapter.get_prices_by_variant_ids(price_ids)

    if len(prices) != len(price_ids):
        raise RuntimeError(
            "One or more price IDs listed in config don't exist in Stripe"
        )


def _collect_all_price_ids(pricing_config: PricingConfig):
    price_set: set[str] = set()
    # _append_prices(price_set, pricing_config["business"]["prices"]["default"])
    _append_prices(price_set, pricing_config["personal"]["prices"]["default"])
    # _append_prices(price_set, pricing_config["business"]["prices"]["complimentary"])
    _append_prices(price_set, pricing_config["personal"]["prices"]["complimentary"])
    # for sale in pricing_config["business"]["prices"]["tiers"]:
    #     _append_prices(price_set, sale["prices"])
    for sale in pricing_config["personal"]["prices"]["tiers"]:
        _append_prices(price_set, sale["prices"])
    return price_set


def _append_prices(price_set: set[str], prices: PriceLookupKeys):
    for price in itertools.chain(prices["annual"].values(), prices["monthly"].values()):
        price_set.add(price[_EFFECTIVE_STAGE])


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


def _validate_plan_names_match_pricing_keys(pricing_config: PricingConfig):
    # _validate_subcategory_plan_names_match_pricing_keys(pricing_config, "business")
    _validate_subcategory_plan_names_match_pricing_keys(pricing_config, "personal")


def _validate_subcategory_plan_names_match_pricing_keys(
    pricing_config: PricingConfig, category: PricingCategories
):
    if category == "business":
        raise NotImplementedError
    known_plan_names = {plan["name"] for plan in pricing_config[category]["plans"]}
    _validate_keys(known_plan_names, pricing_config[category]["prices"]["default"])
    _validate_keys(
        known_plan_names, pricing_config[category]["prices"]["complimentary"]
    )
    for sale in pricing_config[category]["prices"]["tiers"]:
        _validate_keys(known_plan_names, sale["prices"])


def _validate_keys(known_keys: set[str], prices: PriceLookupKeys):
    if set(prices["annual"].keys()) != known_keys:
        raise RuntimeError("Annual pricing plans don't match known plans")
    if set(prices["monthly"].keys()) != known_keys:
        raise RuntimeError("Monthly pricing plans don't match known plans")


def _validate_sale_tier_prices_exist(pricing_config: PricingConfig):
    # _validate_sale_tier_prices_exist_for_category(pricing_config["business"])
    _validate_sale_tier_prices_exist_for_category(pricing_config["personal"])


def _validate_sale_tier_prices_exist_for_category(pricing_category: PricingCategory):
    tier_names = {sale["name"] for sale in pricing_category["prices"]["tiers"]}
    for sale in pricing_category["sales"]:
        if sale["tier"] not in tier_names:
            raise RuntimeError(f"Sale tier {sale['tier']} doesn't exist")


def _validate_marketing_config(marketing_config: MarketingConfig):
    product_updates_id = marketing_config["lists"]["product_updates_id"]
    leads_id = marketing_config["lists"]["leads_id"]
    personal_customers_id = marketing_config["lists"]["personal_customers_id"]
    enterprise_customers_id = marketing_config["lists"]["enterprise_customers_id"]
    service_terms_updates_id = marketing_config["lists"]["service_terms_updates_id"]
    retargeting_id = marketing_config["lists"]["retargeting_id"]
    product_feedback_id = marketing_config["lists"]["product_feedback_id"]

    if (
        len(
            {
                product_updates_id,
                leads_id,
                personal_customers_id,
                enterprise_customers_id,
                service_terms_updates_id,
                retargeting_id,
                product_feedback_id,
            }
        )
        != 7
    ):
        raise RuntimeError("Marketing list IDs must be unique")
