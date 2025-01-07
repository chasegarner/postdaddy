from typing import ReadOnly, TypedDict

from shared.lemonsqueezy.common import LemonsqueezySelfLinks
from shared.lemonsqueezy.objects.checkout import LemonsqueezyCheckoutWithRelationships


class _LemonsqueezyCreateCheckoutResponseJsonApi(TypedDict):
    version: ReadOnly[str]


class LemonsqueezyCreateCheckoutResponse(TypedDict):
    jsonapi: ReadOnly[_LemonsqueezyCreateCheckoutResponseJsonApi]
    links: ReadOnly[LemonsqueezySelfLinks]
    data: ReadOnly[LemonsqueezyCheckoutWithRelationships]
