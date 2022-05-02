from dataclasses import dataclass
from typing import Any, Optional, cast

from shared.error import ValidationError
from shared.routing import RequestContext
from shared.subscription import PersonalSubscriptionTypes, SubscriptionDuration


@dataclass
class DebugRequest:
    personal_subscription: Optional[PersonalSubscriptionTypes]
    subscription_duration: SubscriptionDuration


def validate_debug_request(request: RequestContext):
    if not isinstance(request.body, dict):
        raise ValidationError("Invalid format")
    body = cast(dict[str, Any], request.body)

    try:
        personal_subscription = PersonalSubscriptionTypes(body["personal_subscription"])
    except (KeyError, ValueError):
        personal_subscription = None

    return DebugRequest(personal_subscription, SubscriptionDuration.MONTHLY)
