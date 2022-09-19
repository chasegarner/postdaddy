from datetime import datetime
from typing import Optional

import pytz
import stripe

from shared.config import (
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
    ):
        pass


def get_all_product_prices(
    pricing_config: PricingModel, date: Optional[datetime] = None
) -> UserFacingPrices:
    if not date:
        date = _get_current_date_in_timezone(pricing_config["sale_timezone"])
    sale = _find_sale(pricing_config["sales"], date)
    if sale:
        return {
            "prices": sale["prices"],
            "sale_info": {"title": sale["title"], "description": sale["description"]},
        }
    return {"prices": pricing_config["default_prices"]}


def get_price_id_for_product_type(
    pricing_config: PricingModel,
    subscription_type: SubscriptionTypeLiteral,
    period: PaymentPeriod,
    date: Optional[datetime] = None,
) -> str:
    pricing = get_all_product_prices(pricing_config, date)
    return pricing["prices"][period][subscription_type]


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


def get_prices_from_stripe(known_price_ids: list[str]):
    price_data = stripe.Price.list(
        # lookup_keys=['sample_basic', 'sample_premium'],
        limit=100,
        type="recurring",
        active=True,
    )
