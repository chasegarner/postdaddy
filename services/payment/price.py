from datetime import datetime
import itertools
import json
import logging
from typing import Any, NotRequired, TypedDict

from cachetools import TTLCache, cached
from cachetools.keys import hashkey
import pytz

from shared.config import (
    PaymentPeriod,
    PriceLookupKeys,
    PricingCategories,
    PricingCategory,
    PricingConfig,
    Sale,
    SubscriptionTypeLiteral,
    get_buyable_plan_types,
)
from shared.error import PreconditionError
from shared.stripe import StripeManager
from shared.types import EffectiveApplicationStageName
from shared.util import convert_simple_date_to_datetime

from .model import Price, SaleDescription, UserFacingPrices

logger = logging.getLogger(__name__)


class _IntermediateSaleInfo(TypedDict):
    sale_description: SaleDescription
    sale_price_ids: PriceLookupKeys


class IntermediatePriceInfo(TypedDict):
    regular_price_keys: PriceLookupKeys
    sale_info: NotRequired[_IntermediateSaleInfo]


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
    key = hashkey(pricing_config_str, *args, **kwargs)
    return key


class PricingManager:
    def __init__(
        self, stripe_manager: StripeManager, stage: EffectiveApplicationStageName
    ):
        self._stripe_manager = stripe_manager
        self._stage: EffectiveApplicationStageName = stage

    # TODO: If a user wants in on a sale, they can cancel their subscription, then sign up again. Fix this later.
    def get_public_plan_user_facing_price_data(
        self,
        pricing_config: PricingConfig,
        *,
        category: PricingCategories,
        date: datetime | None = None,
    ) -> UserFacingPrices:
        ids, lookup_key_to_price = self._get_user_facing_price_data(
            pricing_config, category, date=date
        )
        sales_info = ids.get("sale_info")

        plan_types = get_buyable_plan_types(pricing_config, category)

        ret: UserFacingPrices = {
            "prices": {
                "annual": {
                    plan_type: lookup_key_to_price[
                        ids["regular_price_keys"]["annual"][plan_type][self._stage]
                    ]
                    for plan_type in plan_types
                },
                "monthly": {
                    plan_type: lookup_key_to_price[
                        ids["regular_price_keys"]["monthly"][plan_type][self._stage]
                    ]
                    for plan_type in plan_types
                },
            }
        }
        if sales_info:
            ret["sale"] = {
                "info": sales_info["sale_description"],
                "prices": {
                    "annual": {
                        plan_type: lookup_key_to_price[
                            sales_info["sale_price_ids"]["annual"][plan_type][
                                self._stage
                            ]
                        ]
                        for plan_type in plan_types
                    },
                    "monthly": {
                        plan_type: lookup_key_to_price[
                            sales_info["sale_price_ids"]["monthly"][plan_type][
                                self._stage
                            ]
                        ]
                        for plan_type in plan_types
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
            tier, lookup_key_to_price = self._get_prices_for_tier(
                pricing_config, "personal", pricing_tier
            )
            prices = tier["prices"]
        else:
            lookup_key_to_price = self._get_default_prices(pricing_config, "personal")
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
                    plan_type: lookup_key_to_price[
                        prices["annual"][plan_type][self._stage]
                    ]
                    for plan_type in personal_plan_types
                },
                "monthly": {
                    plan_type: lookup_key_to_price[
                        prices["monthly"][plan_type][self._stage]
                    ]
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
        results = self._stripe_manager.get_prices_by_lookup_keys(
            itertools.chain(
                ids["regular_price_keys"]["annual"].values(),
                ids["regular_price_keys"]["monthly"].values(),
                sales_info["sale_price_ids"]["annual"].values(),
                sales_info["sale_price_ids"]["monthly"].values(),
            )
            if sales_info
            else itertools.chain(
                ids["regular_price_keys"]["annual"].values(),
                ids["regular_price_keys"]["monthly"].values(),
            )
        )
        lookup_key_to_price: dict[str, Price] = {
            product["lookup_key"]: {
                "amount": product["unit_amount"],
                "currency": product["currency"],
            }
            for product in results
        }

        return ids, lookup_key_to_price

    def _get_default_prices(
        self,
        pricing_config: PricingConfig,
        category: PricingCategories,
    ):
        if category == "business":
            raise NotImplementedError
        results = self._stripe_manager.get_prices_by_lookup_keys(
            itertools.chain(
                pricing_config[category]["prices"]["default"]["annual"].values(),
                pricing_config[category]["prices"]["default"]["monthly"].values(),
            )
        )
        lookup_key_to_price: dict[str, Price] = {
            product["lookup_key"]: {
                "amount": product["unit_amount"],
                "currency": product["currency"],
            }
            for product in results
        }
        return lookup_key_to_price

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
            raise PreconditionError("Invalid pricing tier")
        results = self._stripe_manager.get_prices_by_lookup_keys(
            itertools.chain(
                match["prices"]["annual"].values(),
                match["prices"]["monthly"].values(),
            )
        )
        lookup_key_to_price: dict[str, Price] = {
            product["lookup_key"]: {
                "amount": product["unit_amount"],
                "currency": product["currency"],
            }
            for product in results
        }
        return match, lookup_key_to_price

    def _get_prices(self, price_key_list: list[str]):
        return self._stripe_manager.get_prices_by_lookup_keys(price_key_list)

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
        lookup_key = pricing["regular_price_keys"][period][subscription_plan]

        if sale := pricing.get("sale_info"):
            sale_lookup_key = sale["sale_price_ids"][period][subscription_plan]
            prices = self._stripe_manager.get_prices_by_lookup_keys(
                [lookup_key, sale_lookup_key]
            )
            return prices[1], prices[0]

        prices = self._stripe_manager.get_prices_by_lookup_keys([lookup_key])
        return prices[0], None

    def get_stripe_price_for_complimentary_subscription(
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
        complimentary_pricing = pricing_config[pricing_category]["prices"][
            "complimentary"
        ]
        lookup_key = complimentary_pricing[period][subscription_plan]

        prices = self._stripe_manager.get_prices_by_lookup_keys([lookup_key])
        return prices[0]

    def get_complimentary_price_for_tier(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        tier: str | None,
    ) -> Price:
        stripe_price = self.get_stripe_price_for_complimentary_subscription(
            pricing_config=pricing_config,
            pricing_category=pricing_category,
            subscription_plan=subscription_plan,
            period=period,
            tier=tier,
        )

        return {
            "amount": stripe_price["unit_amount"],
            "currency": stripe_price["currency"],
        }

    def get_price_for_product_type_and_tier(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        tier: str | None,
    ) -> Price:
        price = self._get_price_for_product_type_and_tier(
            pricing_config=pricing_config,
            pricing_category=pricing_category,
            subscription_plan=subscription_plan,
            period=period,
            tier=tier,
        )

        return {
            "amount": price["unit_amount"],
            "currency": price["currency"],
        }

    def _get_price_for_product_type_and_tier(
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
                raise PreconditionError("Invalid pricing tier")
            lookup_key = match["prices"][period][subscription_plan]
        else:
            lookup_key = pricing_config[pricing_category]["prices"]["default"][period][
                subscription_plan
            ]
        prices = self._stripe_manager.get_prices_by_lookup_keys([lookup_key])
        return prices[0]

    def get_price_id_for_product_type_and_tier(
        self,
        *,
        pricing_config: PricingConfig,
        pricing_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        tier: str | None,
    ):
        price = self._get_price_for_product_type_and_tier(
            pricing_config=pricing_config,
            pricing_category=pricing_category,
            subscription_plan=subscription_plan,
            period=period,
            tier=tier,
        )
        return price["id"]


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
        raise PreconditionError("No matching price tier found for sale")
    return match["prices"]


def _get_current_date_in_timezone(timezone: str):
    tz = pytz.timezone(timezone)
    return tz.localize(datetime.now()).replace(
        hour=0, minute=0, second=0, microsecond=0
    )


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
