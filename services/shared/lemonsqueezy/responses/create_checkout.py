from typing import TypedDict

from shared.lemonsqueezy.objects.checkout import LemonsqueezyCheckout


class _LemonsqueezyCreateCheckoutResponseJsonApi(TypedDict):
    version: str


class _LemonsqueezyCreateCheckoutResponseLinks(TypedDict):
    self: str


class _LemonsqueezyCreateCheckoutResponseDataRelationshipsLinks(TypedDict):
    related: str
    self: str


class _LemonsqueezyCreateCheckoutResponseDataRelationships(TypedDict):
    store: _LemonsqueezyCreateCheckoutResponseDataRelationshipsLinks
    variant: _LemonsqueezyCreateCheckoutResponseDataRelationshipsLinks


class _LemonsqueezyCreateCheckoutResponseDataLinks(TypedDict):
    self: str


class _LemonsqueezyCreateCheckoutResponseData(LemonsqueezyCheckout):
    relationships: _LemonsqueezyCreateCheckoutResponseDataRelationships
    links: _LemonsqueezyCreateCheckoutResponseDataLinks


class LemonsqueezyCreateCheckoutResponse(TypedDict):
    jsonapi: _LemonsqueezyCreateCheckoutResponseJsonApi
    links: _LemonsqueezyCreateCheckoutResponseLinks
    data: _LemonsqueezyCreateCheckoutResponseData
