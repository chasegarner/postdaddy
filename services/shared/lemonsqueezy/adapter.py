from typing import Literal, TypedDict, cast

from shared.dynamo import DynamoAdapter
from shared.lemonsqueezy.common import LemonsqueezyApiHeaders

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_CUSTOMER_KEY = "stripe_customer"


class LemonsqueezyKeys(TypedDict):
    api_key: str
    signing_secret: str


class _CustomerRow(TypedDict):
    id: str
    sk: Literal["customer"]
    customer_id: str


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


class HighLevelLemonsqueezyAdapter:
    def __init__(
        self,
        lemonsqueezy_adapter: LemonsqueezyAdapter,
        subscription_table_adapter: DynamoAdapter,
    ):
        self._lemonsqueezy = lemonsqueezy_adapter
        self._subscription_table_adapter = subscription_table_adapter

    def get_customer_id_for_user(self, user_id: str):
        raw_customer_row = self._subscription_table_adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": f"{user_id}"},
            {"name": _SORT_KEY_NAME, "value": _CUSTOMER_KEY},
        )
        customer_row = cast(_CustomerRow | None, raw_customer_row)

        return customer_row["customer_id"] if customer_row else None

    def update_customer_email_address_if_exists(self, user_id: str, email_address: str):
        customer_id = self.get_customer_id_for_user(user_id)
        if not customer_id:
            return
        # TODO: try/except
        self._lemonsqueezy.update_customer(customer_id, email=email_address)
