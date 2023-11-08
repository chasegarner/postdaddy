from typing import TypedDict

from shared.lemonsqueezy.common import LemonsqueezySelfLinks
from shared.lemonsqueezy.objects.checkout import LemonsqueezyCheckoutWithRelationships


class _LemonsqueezyCreateCheckoutResponseJsonApi(TypedDict):
    version: str


class LemonsqueezyCreateCheckoutResponse(TypedDict):
    jsonapi: _LemonsqueezyCreateCheckoutResponseJsonApi
    links: LemonsqueezySelfLinks
    data: LemonsqueezyCheckoutWithRelationships
