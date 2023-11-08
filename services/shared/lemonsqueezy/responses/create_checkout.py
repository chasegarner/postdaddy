from typing import TypedDict

from shared.lemonsqueezy.common import (
    LemonsqueezyRelationshipLinksItem,
    LemonsqueezySelfLinks,
)
from shared.lemonsqueezy.objects.checkout import LemonsqueezyCheckout


class _LemonsqueezyCreateCheckoutResponseJsonApi(TypedDict):
    version: str


class _LemonsqueezyCreateCheckoutResponseDataRelationships(TypedDict):
    store: LemonsqueezyRelationshipLinksItem
    variant: LemonsqueezyRelationshipLinksItem


class _LemonsqueezyCreateCheckoutResponseData(LemonsqueezyCheckout):
    relationships: _LemonsqueezyCreateCheckoutResponseDataRelationships
    links: LemonsqueezySelfLinks


class LemonsqueezyCreateCheckoutResponse(TypedDict):
    jsonapi: _LemonsqueezyCreateCheckoutResponseJsonApi
    links: LemonsqueezySelfLinks
    data: _LemonsqueezyCreateCheckoutResponseData
