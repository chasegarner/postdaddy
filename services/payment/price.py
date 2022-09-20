from datetime import datetime
import itertools
from typing import Optional

import pytz
import stripe

from shared.config import (
    IntermediatePriceInfo,
    PaymentPeriod,
    PricingModel,
    Sale,
    SubscriptionTypeLiteral,
    UserFacingPrices,
)
from shared.model import StripeKeys
from shared.util import convert_simple_date_to_datetime


class PricingManager:
    def __init__(self, stripe_keys: StripeKeys):
        self._stripe_keys = stripe_keys

    def get_user_facing_price_data(
        self, pricing_config: PricingModel, date: Optional[datetime] = None
    ) -> UserFacingPrices:
        ids = get_all_product_price_ids(pricing_config, date=date)
        return _get_prices_from_ids(ids, self._stripe_keys["secret_key"])

    def get_price_id_for_product_types(
        self,
        *,
        pricing_config: PricingModel,
        subscription_type: SubscriptionTypeLiteral,
        period: PaymentPeriod,
        date: Optional[datetime] = None,
    ):
        pricing = get_all_product_price_ids(pricing_config, date)
        return pricing["price_ids"][period][subscription_type]


def _get_prices_from_ids(
    ids: IntermediatePriceInfo, secret_key: str
) -> UserFacingPrices:
    results = stripe.Price.list(
        lookup_keys=list(
            itertools.chain(
                ids["price_ids"]["annual"].values(),
                ids["price_ids"]["monthly"].values(),
            )
        ),
        limit=100,
        type="recurring",
        active=True,
        api_key=secret_key,
    )
    lookup_key_to_price: dict[str, int] = {
        product["lookup_key"]: product["unit_amount"] for product in results["data"]
    }

    ret: UserFacingPrices = {
        "prices": {
            "annual": {
                "personal": lookup_key_to_price[ids["price_ids"]["annual"]["personal"]],
                "premium": lookup_key_to_price[ids["price_ids"]["annual"]["premium"]],
                "small_business": lookup_key_to_price[
                    ids["price_ids"]["annual"]["small_business"]
                ],
                "enterprise": lookup_key_to_price[
                    ids["price_ids"]["annual"]["enterprise"]
                ],
            },
            "monthly": {
                "personal": lookup_key_to_price[
                    ids["price_ids"]["monthly"]["personal"]
                ],
                "premium": lookup_key_to_price[ids["price_ids"]["monthly"]["premium"]],
                "small_business": lookup_key_to_price[
                    ids["price_ids"]["monthly"]["small_business"]
                ],
                "enterprise": lookup_key_to_price[
                    ids["price_ids"]["monthly"]["enterprise"]
                ],
            },
        }
    }
    sales_info = ids.get("sale_info")
    if sales_info:
        ret["sale_info"] = sales_info
    return ret


def get_all_product_price_ids(
    pricing_config: PricingModel, date: Optional[datetime] = None
) -> IntermediatePriceInfo:
    if not date:
        date = _get_current_date_in_timezone(pricing_config["sale_timezone"])
    sale = _find_sale(pricing_config["sales"], date)
    if sale:
        return {
            "price_ids": sale["prices"],
            "sale_info": {"title": sale["title"], "description": sale["description"]},
        }
    return {"price_ids": pricing_config["default_prices"]}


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
