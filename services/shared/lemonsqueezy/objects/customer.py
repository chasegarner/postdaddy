from typing import Literal, ReadOnly, TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)


class _LemonsqueezyCustomerAttributesUrls(TypedDict):
    customer_portal: ReadOnly[str | None]


class _LemonsqueezyCustomerAttributes(TypedDict):
    store_id: ReadOnly[int]
    name: ReadOnly[str]
    email: ReadOnly[str]
    status: ReadOnly[
        Literal[
            "subscribed",
            "unsubscribed",
            "archived",
            "requires_verification",
            "invalid_email",
            "bounced",
        ]
    ]
    city: ReadOnly[str | None]
    region: ReadOnly[str | None]
    country: ReadOnly[str]
    total_revenue_currency: ReadOnly[int]
    mrr: ReadOnly[int]
    status_formatted: ReadOnly[str]
    country_formatted: ReadOnly[str]
    total_revenue_currency_formatted: ReadOnly[str]
    mrr_formatted: ReadOnly[str]
    urls: ReadOnly[_LemonsqueezyCustomerAttributesUrls]
    created_at: ReadOnly[str]
    updated_at: ReadOnly[str]
    test_mode: ReadOnly[bool]


class LemonsqueezyCustomer(TypedDict):
    type: ReadOnly[Literal["customers"]]
    id: ReadOnly[int]
    attributes: ReadOnly[_LemonsqueezyCustomerAttributes]


class _LemonsqueezyCustomerRelationships(
    TypedDict(
        "_LemonsqueezyCustomerRelationshipsHyphenatedAttributes",
        {
            "license-keys": ReadOnly[LemonsqueezyRelationshipLinksItem],
        },
    )
):
    store: ReadOnly[LemonsqueezyRelationshipLinksItem]
    orders: ReadOnly[LemonsqueezyRelationshipLinksItem]
    subscriptions: ReadOnly[LemonsqueezyRelationshipLinksItem]


class LemonsqueezyCustomerWithRelationships(LemonsqueezyCustomer):
    relationships: ReadOnly[_LemonsqueezyCustomerRelationships]
    links: ReadOnly[LemonsqueezySelfLinks]
