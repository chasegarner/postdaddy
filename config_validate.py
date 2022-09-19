from datetime import datetime, tzinfo
import json
from pathlib import Path
from typing import Any, Literal, Optional, TypedDict

import pytz
import stripe
from trycast import trycast  # type: ignore


class TierPriceLookupKeys(TypedDict):
    personal: str
    premium: str
    small_business: str
    enterprise: str


class Prices(TypedDict):
    monthly: TierPriceLookupKeys
    annual: TierPriceLookupKeys


class _SaleBase(TypedDict):
    title: str
    description: str


class Sale(_SaleBase):
    start_date: str
    end_date: str
    prices: Prices


class PricingModel(TypedDict):
    default_prices: Prices
    sales: list[Sale]
    sale_timezone: str


class RootPricingModel(TypedDict):
    pricing: PricingModel


class _UserFacingPricesBase(TypedDict, total=False):
    sale_info: _SaleBase


class UserFacingPrices(_UserFacingPricesBase):
    prices: Prices


PaymentPeriod = Literal["monthly", "annual"]
SubscriptionTypeLiteral = Literal["personal", "premium", "small_business", "enterprise"]


def get_all_product_prices(
    raw_configuration: str, date: Optional[datetime] = None
) -> UserFacingPrices:
    config = load_and_validate_raw_config(raw_configuration)
    if not date:
        date = get_current_date_in_timezone(config["sale_timezone"])
    sale = find_sale(config["sales"], date)
    if sale:
        return {
            "prices": sale["prices"],
            "sale_info": {"title": sale["title"], "description": sale["description"]},
        }
    return {"prices": config["default_prices"]}


def get_price_id_for_product_type(
    subscription_type: SubscriptionTypeLiteral,
    period: PaymentPeriod,
    raw_configuration: str,
    date: Optional[datetime] = None,
) -> str:
    pricing = get_all_product_prices(raw_configuration, date)
    return pricing["prices"][period][subscription_type]


def get_current_pricing_config(config_path: Path):
    config = load_and_validate_config(config_path)
    current_date = get_current_date_in_timezone(config["sale_timezone"])
    sale = find_sale(config["sales"], current_date)
    if sale:
        return sale["prices"]
    return config["default_prices"]


def load_and_validate_config(config_path: Path):
    try:
        with open(config_path, mode="r") as config_file:
            data = json.load(config_file)
    except FileNotFoundError:
        raise RuntimeError(f'File "{config_path}" does not exist')
    except OSError as e:
        raise RuntimeError(f'Error loading config file "{config_path}": {e}')
    return _validate_config(data)


def load_and_validate_raw_config(raw_configuration: str):
    try:
        data = json.loads(raw_configuration)
    except ValueError as e:
        raise RuntimeError(f"Error decoding configuration JSON: {e}")
    return _validate_config(data)


def _validate_config(raw_data: dict[str, Any]):
    instance = trycast(RootPricingModel, raw_data)
    if not instance:
        raise RuntimeError("Pricing data does not match the model")
    pricing_model = instance["pricing"]
    _validate_timezone(pricing_model["sale_timezone"])
    return pricing_model


def get_current_date_in_timezone(timezone: str):
    tz = pytz.timezone(timezone)
    return tz.localize(datetime.now()).replace(
        hour=0, minute=0, second=0, microsecond=0
    )


def find_sale(sales: list[Sale], current_date: datetime):
    for sale in sales:
        start_date = _simple_date_to_datetime(sale["start_date"], current_date.tzinfo)
        end_date = _simple_date_to_datetime(sale["end_date"], current_date.tzinfo)
        if current_date >= start_date and current_date <= end_date:
            return sale
    return None


def get_prices_from_stripe(known_price_ids: list[str]):
    price_data = stripe.Price.list(
        # lookup_keys=['sample_basic', 'sample_premium'],
        limit=100,
        type="recurring",
        active=True,
        api_key="REDACTED_STRIPE_TEST_KEY",
    )

    print(price_data)

    # for price in price_data:
    #     pass

    # return {
    #     "known_id": {
    #         "price": "",
    #     }
    # }


def get_current_price_for_subscription_type(subscription_type: str):
    pass


def _simple_date_to_datetime(date_string: str, timezone: Optional[tzinfo]):
    year, month, day = date_string.split("-")
    return datetime(int(year), int(month), int(day), tzinfo=timezone)


# def _validate_price_ids_in_stripe():
#     pass


def _validate_timezone(timezone: str):
    if timezone not in pytz.all_timezones_set:
        raise RuntimeError(f'Invalid timezone: "{timezone}"')


# def _validate_date_ranges(sales: list[Sale]):
#     for sale in sales:
#         _validate_date_range(sale["start_date"], sale["end_date"])


# def _validate_date_range(start_date: str, end_date: str):
#     _validate_is_date(start_date)
#     _validate_is_date(end_date)
#     _validate_end_date_gt_start_date(start_date, end_date)


if __name__ == "__main__":
    print(get_current_pricing_config(Path("price-config.json")))
    print(get_prices_from_stripe([]))
