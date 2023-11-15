from typing import TypedDict

from shared.lemonsqueezy.common import LemonsqueezySelfLinks
from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)


class _LemonsqueezyGetSubscriptionResponseJsonApi(TypedDict):
    version: str


class LemonsqueezyGetSubscriptionResponse(TypedDict):
    jsonapi: _LemonsqueezyGetSubscriptionResponseJsonApi
    links: LemonsqueezySelfLinks
    data: LemonsqueezySubscriptionWithRelationships
