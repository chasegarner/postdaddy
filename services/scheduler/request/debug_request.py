from dataclasses import dataclass
from typing import Any, Optional, cast

from shared.error import ValidationError
from shared.routing import RequestContext
from shared.subscription import (
    PersonalSubscriptionTypes,
    SubscriptionDuration,
    SubscriptionType,
    TeamSubscriptionTypes,
)


@dataclass
class DebugRequest:
    subscription: Optional[SubscriptionType]
    subscription_duration: SubscriptionDuration


def validate_debug_request(request: RequestContext, is_team: bool):
    if not isinstance(request.body, dict):
        raise ValidationError("Invalid format")
    body = cast(dict[str, Any], request.body)

    try:
        if is_team:
            subscription = TeamSubscriptionTypes(body["subscription"])
        else:
            subscription = PersonalSubscriptionTypes(body["subscription"])
    except (KeyError, ValueError):
        subscription = None

    return DebugRequest(subscription, SubscriptionDuration.MONTHLY)
