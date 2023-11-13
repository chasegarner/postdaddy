from collections.abc import Iterable
from typing import Literal, TypedDict, cast

from shared.config import PaymentPeriod, PricingCategories
from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.api import LemonsqueezyAdapter, LemonsqueezyApiError

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "customer"
_SUBSCRIPTION_PRICE_PARTITION_KEY_VALUE = "subscription-price"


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


# class _LemonsqueezyCachedUpdatePaymentMethodRow(TypedDict):
#     pass


class _LemonsqueezyCachedPriceData(TypedDict):
    id: Literal["subscription-price"]
    sk: str
    price_id: str
    unit_amount: int


class _SimplePrice(TypedDict):
    id: str
    unit_amount: int
    currency: Literal["usd"]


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

    def cancel_subscription(self, user_id: str):
        pass

    def resume_subscription(self, user_id: str):
        pass

    def generate_update_payment_method_url(self, user_id: str):
        pass

    def get_prices_by_variant_ids(self, keys: Iterable[str]) -> list[_SimplePrice]:
        # Query for existing prices with batch_read
        # Fill in the gaps with API calls
        pass
