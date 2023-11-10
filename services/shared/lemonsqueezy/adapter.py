from typing import Literal, TypedDict, cast

import httpx

from shared.config import PaymentPeriod, PricingCategories
from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.common import LemonsqueezyApiHeaders

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "customer"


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


class LemonsqueezyAdapter:
    def __init__(self, api_key: str):
        self._api_headers: LemonsqueezyApiHeaders = {
            "accept": "application/vnd.api+json",
            "content-type": "application/vnd.api+json",
            "authorization": f"Bearer {api_key}",
        }

    def update_customer(
        self,
        customer_id: str,
        *,
        name: str | None = None,
        email: str | None = None,
        city: str | None = None,
        region: str | None = None,
        country: str | None = None,
        status: Literal["archive"] | None = None,
    ):
        pass

    def create_subscription_checkout(
        self, variant_id: str, subscription_metadata: PostDaddySubscriptionMetadata
    ):
        pass

    def get_price_data_for_variant(self, variant_id: str):
        pass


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
        # TODO: try/except
        self._lemonsqueezy.update_customer(customer_id, email=email_address)
