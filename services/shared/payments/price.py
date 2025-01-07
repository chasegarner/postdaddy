from datetime import datetime
import itertools
import json
import logging
from typing import Any, Final, NotRequired, ReadOnly, TypedDict
import zoneinfo

from cachetools import TTLCache, cached
from cachetools.keys import hashkey

from shared.config import (
    LookupKeyPerStage,
    PaymentPeriod,
    PriceLookupKeys,
    PricingCategories,
    PricingCategory,
    PricingConfig,
    Sale,
    SubscriptionTypeLiteral,
    get_buyable_plan_types,
)
from shared.date import convert_simple_date_to_datetime
from shared.error import PreconditionError
from shared.lemonsqueezy.ls import HighLevelLemonsqueezyAdapter, SimplePrice
from shared.types import EffectiveApplicationStageName

from .model import Price, SaleDescription, UserFacingPrices

logger: Final = logging.getLogger(__name__)


class _IntermediateSaleInfo(TypedDict):
    sale_description: ReadOnly[SaleDescription]
    sale_price_ids: ReadOnly[PriceLookupKeys]


class IntermediatePriceInfo(TypedDict):
    regular_price_keys: ReadOnly[PriceLookupKeys]
    sale_info: ReadOnly[NotRequired[_IntermediateSaleInfo]]


def _custom_key(
    _self: Any,
    pricing_config: PricingConfig,
    category: PricingCategories,
    *args: Any,
    **kwargs: Any,
):
    if category == "business":
        raise NotImplementedError
    pricing_config_str = json.dumps(pricing_config[category])
    return hashkey(pricing_config_str, *args, **kwargs)


class PricingManager:
    def __init__(
        self,
        lemonsqueezy_adapter: HighLevelLemonsqueezyAdapter,
        stage: EffectiveApplicationStageName,
    ):
        self._lemonsqueezy_adapter = lemonsqueezy_adapter
        self._stage: EffectiveApplicationStageName = stage

    # TODO: If a user wants in on a sale, they can cancel their subscription, then sign up again. Fix this later.
    def get_public_plan_user_facing_price_data(
        self,
        pricing_config: PricingConfig,
        *,
        category: PricingCategories,
        date: datetime | None = None,
    ) -> UserFacingPrices:
        ids, variant_id_to_price = self._get_user_facing_price_data(
            pricing_config, category, date=date
        )
        sales_info = ids.get("sale_info")

        plan_types = get_buyable_plan_types(pricing_config, category)

        ret: UserFacingPrices = {
            "prices": {
                "annual": {
                    plan_type: _convert_to_standard_price(
                        variant_id_to_price[
                            ids["regular_price_keys"]["annual"][plan_type][self._stage]
                        ]
                    )
                    for plan_type in plan_types
                },
                "monthly": {
                    plan_type: _convert_to_standard_price(
                        variant_id_to_price[
                            ids["regular_price_keys"]["monthly"][plan_type][self._stage]
                        ]
                    )
                    for plan_type in plan_types
                },
            }
        }
        if sales_info:
            ret["sale"] = {
                "info": sales_info["sale_description"],
                "prices": {
                    "annual": {
                        plan_type: _convert_to_standard_price(
                            variant_id_to_price[
                                sales_info["sale_price_ids"]["annual"][plan_type][
                                    self._stage
                                ]
                            ]
                        )
                        for plan_type in plan_types
                    },
                    "monthly": {
                        plan_type: _convert_to_standard_price(
                            variant_id_to_price[
                                sales_info["sale_price_ids"]["monthly"][plan_type][
                                    self._stage
                                ]
                            ]
                        )
                        for plan_type in plan_types
                    },
                },
            }
        return ret

    def get_tier_locked_price_data(
        self,
        pricing_config: PricingConfig,
        *,
        pricing_tier: str,
    ):
        tier, locked_variant_id_to_price = self._get_prices_for_tier(
            pricing_config, "personal", pricing_tier
        )
        locked_prices = tier["prices"]

        regular_variant_id_to_price = self._get_default_prices(
            pricing_config, "personal"
        )
        regular_prices = pricing_config["personal"]["prices"]["default"]

        personal_plan_types = get_buyable_plan_types(pricing_config, "personal")

        ret: UserFacingPrices = {
            "prices": {
                "annual": {
                    plan_type: _convert_to_standard_price(
                        regular_variant_id_to_price[
                            regular_prices["annual"][plan_type][self._stage]
                        ]
                    )
                    for plan_type in personal_plan_types
                },
                "monthly": {
                    plan_type: _convert_to_standard_price(
                        regular_variant_id_to_price[
                            regular_prices["monthly"][plan_type][self._stage]
                        ]
                    )
                    for plan_type in personal_plan_types
                },
            },
            "sale": {
                "info": {
                    "title": "Special Pricing Unlocked",
                    "description": f"Your account is entitled to lifetime {tier['name']} pricing!",
                },
                "prices": {
                    "annual": {
                        plan_type: _convert_to_standard_price(
                            locked_variant_id_to_price[
                                locked_prices["annual"][plan_type][self._stage]
                            ]
                        )
                        for plan_type in personal_plan_types
                    },
                    "monthly": {
                        plan_type: _convert_to_standard_price(
                            locked_variant_id_to_price[
                                locked_prices["monthly"][plan_type][self._stage]
                            ]
                        )
                        for plan_type in personal_plan_types
                    },
                },
            },
        }
        return ret

    def get_personal_user_upgrade_pricing(
        self,
        pricing_config: PricingConfig,
        current_plan: SubscriptionTypeLiteral,
        pricing_tier: str | None,
    ):
        if pricing_tier:
            tier, variant_id_to_price = self._get_prices_for_tier(
                pricing_config, "personal", pricing_tier
            )
            prices = tier["prices"]
        else:
            variant_id_to_price = self._get_default_prices(pricing_config, "personal")
            prices = pricing_config["personal"]["prices"]["default"]

        personal_plan_types = get_buyable_plan_types(pricing_config, "personal")

        # If the user's current plan is no longer purchasable, let them know with the caveat flag
        if current_plan not in personal_plan_types:
            personal_plan_types.append(current_plan)
            buyable_caveat = True
        else:
            buyable_caveat = False

        ret: UserFacingPrices = {
            "prices": {
                "annual": {
                    plan_type: _convert_to_standard_price(
                        variant_id_to_price[prices["annual"][plan_type][self._stage]]
                    )
                    for plan_type in personal_plan_types
                },
                "monthly": {
                    plan_type: _convert_to_standard_price(
                        variant_id_to_price[prices["monthly"][plan_type][self._stage]]
                    )
                    for plan_type in personal_plan_types
                },
            }
        }
        return ret, buyable_caveat

    @cached(cache=TTLCache(maxsize=5, ttl=300), key=_custom_key)
    def _get_user_facing_price_data(
        self,
        pricing_config: PricingConfig,
        category: PricingCategories,
        date: datetime | None,
    ):
        ids = get_all_product_price_ids(pricing_config, category, date=date)
        sales_info = ids.get("sale_info")
        results = self._lemonsqueezy_adapter.get_prices_by_variant_ids(
            itertools.chain(
                _get_price_ids_from_chunk(
                    ids["regular_price_keys"]["annual"], self._stage
                ),
                _get_price_ids_from_chunk(
                    ids["regular_price_keys"]["monthly"], self._stage
                ),
                _get_price_ids_from_chunk(
                    sales_info["sale_price_ids"]["annual"], self._stage
                ),
                _get_price_ids_from_chunk(
                    sales_info["sale_price_ids"]["monthly"], self._stage
                ),
            )
            if sales_info
            else itertools.chain(
                _get_price_ids_from_chunk(
                    ids["regular_price_keys"]["annual"], self._stage
                ),
                _get_price_ids_from_chunk(
                    ids["regular_price_keys"]["monthly"], self._stage
                ),
            )
        )
        return ids, results

    def _get_default_prices(
        self,
        pricing_config: PricingConfig,
        category: PricingCategories,
    ):
        if category == "business":
            raise NotImplementedError
        return self._lemonsqueezy_adapter.get_prices_by_variant_ids(
            itertools.chain(
                _get_price_ids_from_chunk(
                    pricing_config[category]["prices"]["default"]["annual"], self._stage
                ),
                _get_price_ids_from_chunk(
                    pricing_config[category]["prices"]["default"]["monthly"],
                    self._stage,
                ),
            )
        )

    def _get_prices_for_tier(
        self,
        pricing_config: PricingConfig,
        category: PricingCategories,
        pricing_tier: str,
    ):
        if category == "business":
            raise NotImplementedError
        pricing_tier_list = pricing_config[category]["prices"]["tiers"]
        match = next(
            (item for item in pricing_tier_list if item["name"] == pricing_tier), None
        )
        if not match:
            error_message = "Invalid pricing tier"
            raise PreconditionError(error_message)
        results = self._lemonsqueezy_adapter.get_prices_by_variant_ids(
            itertools.chain(
                _get_price_ids_from_chunk(match["prices"]["annual"], self._stage),
                _get_price_ids_from_chunk(match["prices"]["monthly"], self._stage),
            )
        )
        return match, results

    def _get_prices(self, price_key_list: list[str]):
        return self._lemonsqueezy_adapter.get_prices_by_variant_ids(price_key_list)

    def get_price_and_sale_price_for_product_types(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        date: datetime | None = None,
    ):
        pricing = get_all_product_price_ids(pricing_config, pricing_category, date)
        variant_id = pricing["regular_price_keys"][period][subscription_plan][
            self._stage
        ]

        if sale := pricing.get("sale_info"):
            sale_variant_id = sale["sale_price_ids"][period][subscription_plan][
                self._stage
            ]
            prices = self._lemonsqueezy_adapter.get_prices_by_variant_ids(
                [variant_id, sale_variant_id]
            )
            return prices[variant_id], prices[sale_variant_id]

        normal_price = self._lemonsqueezy_adapter.get_price_by_variant_id(variant_id)
        return normal_price, None

    def get_raw_price_for_complimentary_subscription(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        tier: (
            str | None
        ),  # Required only for signature compatibility with get_price_for_product_type_and_tier
    ):
        if pricing_category == "business":
            raise NotImplementedError
        complimentary_pricing = pricing_config[pricing_category]["prices"][
            "complimentary"
        ]
        variant_id = complimentary_pricing[period][subscription_plan][self._stage]

        return self._lemonsqueezy_adapter.get_price_by_variant_id(variant_id)

    def get_price_for_product_type_and_tier(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        tier: str | None,
    ):
        if pricing_category == "business":
            raise NotImplementedError
        if tier:
            pricing_tier_list = pricing_config[pricing_category]["prices"]["tiers"]
            match = next(
                (item for item in pricing_tier_list if item["name"] == tier), None
            )
            if not match:
                error_message = "Invalid pricing tier"
                raise PreconditionError(error_message)
            variant_id = match["prices"][period][subscription_plan][self._stage]
        else:
            variant_id = pricing_config[pricing_category]["prices"]["default"][period][
                subscription_plan
            ][self._stage]
        return self._lemonsqueezy_adapter.get_price_by_variant_id(variant_id)

    def get_current_variant_id(
        self,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
    ):
        ids, _ = self._get_user_facing_price_data(
            pricing_config, pricing_category, date=None
        )

        if sales_data := ids.get("sale_info"):
            return sales_data["sale_price_ids"][period][subscription_plan][self._stage]
        return ids["regular_price_keys"][period][subscription_plan][self._stage]

    def get_locked_tier_variant_id(
        self,
        pricing_config: PricingConfig,
        *,
        pricing_category: PricingCategories,
        period: PaymentPeriod,
        subscription_plan: SubscriptionTypeLiteral,
        tier: str,
    ):
        tiers = pricing_config["personal"]["prices"]["tiers"]
        matched_tiers = [tier_data for tier_data in tiers if tier_data["name"] == tier]
        if not matched_tiers:
            return None
        matched_tier = matched_tiers[0]

        return matched_tier["prices"][period][subscription_plan][self._stage]


def get_all_product_price_ids(
    pricing_config: PricingConfig,
    category: PricingCategories,
    date: datetime | None = None,
) -> IntermediatePriceInfo:
    if category == "business":
        raise NotImplementedError
    if not date:
        date = _get_current_date_in_timezone(pricing_config["sale_timezone"])
    sale = _find_sale(pricing_config[category]["sales"], date)
    if sale:
        sale_prices = _get_prices_for_sale(sale, pricing_config[category])
        return {
            "sale_info": {
                "sale_price_ids": sale_prices,
                "sale_description": {
                    "title": sale["title"],
                    "description": sale["description"],
                },
            },
            "regular_price_keys": pricing_config[category]["prices"]["default"],
        }
    return {"regular_price_keys": pricing_config[category]["prices"]["default"]}


def _get_prices_for_sale(sale: Sale, category: PricingCategory):
    pricing_tier_list = category["prices"]["tiers"]
    match = next(
        (item for item in pricing_tier_list if item["name"] == sale["tier"]), None
    )
    if match is None:
        error_message = "No matching price tier found for sale"
        raise PreconditionError(error_message)
    return match["prices"]


def _get_current_date_in_timezone(timezone: str):
    tz = zoneinfo.ZoneInfo(timezone)
    return datetime.now(tz=tz).replace(hour=0, minute=0, second=0, microsecond=0)


def _find_sale(sales: list[Sale], current_date: datetime):
    for sale in sales:
        start_date = convert_simple_date_to_datetime(
            sale["start_date"], current_date.tzinfo
        )
        end_date = convert_simple_date_to_datetime(
            sale["end_date"], current_date.tzinfo
        )
        if current_date >= start_date and current_date <= end_date:
            return sale
    return None


def _get_price_ids_from_chunk(
    pricing_data: dict[SubscriptionTypeLiteral, LookupKeyPerStage],
    stage: EffectiveApplicationStageName,
):
    return [
        variant_id_per_stage[stage] for variant_id_per_stage in pricing_data.values()
    ]


def _convert_to_standard_price(simple_price: SimplePrice) -> Price:
    return {
        "amount": simple_price["amount"],
        "currency": simple_price["currency"],
    }
