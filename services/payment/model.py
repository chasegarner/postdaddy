from typing import TypedDict


class StripeKeys(TypedDict):
    personal_price_id: str
    premium_price_id: str
    small_business_price_id: str
    enterprise_price_id: str
    publishable_key: str
    secret_key: str
    webhook_key: str
