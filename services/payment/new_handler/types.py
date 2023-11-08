from typing import TypedDict

from shared.config import PaymentPeriod, PricingCategories


class PostDaddySubscriptionMetadata(TypedDict):
    user_id: str
    plan: str  # TODO: Stronger type
    period: PaymentPeriod
    pricing_tier: str | None
    category: PricingCategories
    comp: bool
