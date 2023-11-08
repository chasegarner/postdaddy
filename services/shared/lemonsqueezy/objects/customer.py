from typing import Literal, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyCustomerAttributesUrls(TypedDict):
    customer_portal: str | None


class _LemonsqueezyCustomerAttributes(TypedDict):
    store_id: int
    name: str
    email: str
    status: Literal[
        "subscribed",
        "unsubscribed",
        "archived",
        "requires_verification",
        "invalid_email",
        "bounced",
    ]
    city: str | None
    region: str | None
    country: str
    total_revenue_currency: int
    mrr: int
    status_formatted: str
    country_formatted: str
    total_revenue_currency_formatted: str
    mrr_formatted: str
    urls: _LemonsqueezyCustomerAttributesUrls
    created_at: str
    updated_at: str
    test_mode: bool


class LemonsqueezyCustomer(TypedDict):
    type: Literal["customers"]
    id: int
    attributes: _LemonsqueezyCustomerAttributes


class _LemonsqueezyCustomerRelationships(
    TypedDict(
        "_LemonsqueezyCustomerRelationshipsHyphenatedAttributes",
        {
            "license-keys": LemonsqueezyRelationshipLinksItem,
        },
    )
):
    store: LemonsqueezyRelationshipLinksItem
    orders: LemonsqueezyRelationshipLinksItem
    subscriptions: LemonsqueezyRelationshipLinksItem


class LemonsqueezyCustomerWithRelationships(LemonsqueezyCustomer):
    relationships: _LemonsqueezyCustomerRelationships
    links: LemonsqueezySelfLinks
