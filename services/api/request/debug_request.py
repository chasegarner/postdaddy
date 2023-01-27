from dataclasses import dataclass
from typing import Any, Optional, cast

from shared.error import ValidationError
from shared.routing import RequestContext
from shared.subscription import (
    SubscriptionPeriod,
    SubscriptionPlan,
)


@dataclass
class DebugRequest:
    subscription: Optional[SubscriptionPlan]
    subscription_period: SubscriptionPeriod


def validate_debug_request(request: RequestContext, is_team: bool):
    if not isinstance(request.body, dict):
        raise ValidationError("Invalid format")
    body = cast(dict[str, Any], request.body)

    try:
        if is_team:
            subscription = body["subscription"]
        else:
            subscription = body["subscription"]
    except (KeyError, ValueError):
        subscription = None

    return DebugRequest(subscription, "monthly")
