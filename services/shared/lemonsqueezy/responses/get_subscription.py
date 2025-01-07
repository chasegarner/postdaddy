from typing import ReadOnly, TypedDict

from shared.lemonsqueezy.common import LemonsqueezySelfLinks
from shared.lemonsqueezy.objects.subscription import (
    LemonsqueezySubscriptionWithRelationships,
)


class _LemonsqueezyGetSubscriptionResponseJsonApi(TypedDict):
    version: ReadOnly[str]


class LemonsqueezyGetSubscriptionResponse(TypedDict):
    jsonapi: ReadOnly[_LemonsqueezyGetSubscriptionResponseJsonApi]
    links: ReadOnly[LemonsqueezySelfLinks]
    data: ReadOnly[LemonsqueezySubscriptionWithRelationships]
