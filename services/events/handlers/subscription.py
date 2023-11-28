import logging
import time

from shared.alerts import send_alarm, send_alert
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventNotRetryableError, EventType
from shared.events.subscription import SubscriptionDowngradedEventPayload
from shared.lemonsqueezy.ls import (
    PaymentOperationInternalError,
    PaymentServiceUnavailableError,
)

logger = logging.getLogger(__name__)


# TODO: If the service is not available, retry up to 3 times, exponntial backoff


def register_event_types():
    return {EventType.SUBSCRIPTION_DOWNGRADED: run_subscription_downgraded_event}


def run_subscription_downgraded_event(
    context: RunnerContext,
    _entity_id: str,
    event: SubscriptionDowngradedEventPayload,
    event_info: EventInfo,
) -> bool:
    try:
        downgrade_succeeded = _attempt_downgrade(context, event)
    except EventNotRetryableError:
        # TODO: Downgrade behavior
        raise

    if not downgrade_succeeded and not event_info.will_retry:
        # TODO
        # Cancel the user's subscription to ensure that they're not charged?
        # Or maybe cancel it, then stick them on a grace period since it's not their fault
        pass

    return downgrade_succeeded

    try:
        context.lemonsqueezy_adapter.downgrade_subscription(
            event["subscription_id"], event["new_variant_id"]
        )
    except Exception as e:
        logger.exception(
            "Failed to downgrade a user's subscription within Lemonsqueezy; will cancel it as a fallback so the user doesn't get charged for the incorrect subscription"
        )
        send_alert(
            f"Failed to downgrade a user's Lemonsqueezy subscription (exception: {e.__class__.__name__}); will cancel it to prevent a charge that's too high"
        )
        try:
            context.lemonsqueezy_adapter.cancel_subscription(event["subscription_id"])
        except Exception:
            logger.exception("Failed to cancel a user's subscription on Lemonsqueezy")
            send_alarm(
                f"Also failed to cancel a user's subscription (exception: {e.__class__.__name__})"
            )
    return True


# This is my KISS exponential backoff
_ATTEMPT_TIMES = [0, 1, 3]


def _attempt_downgrade(
    context: RunnerContext, event: SubscriptionDowngradedEventPayload
):
    for attempt_wait_time in _ATTEMPT_TIMES:
        if attempt_wait_time > 0:
            time.sleep(attempt_wait_time)
        try:
            context.lemonsqueezy_adapter.downgrade_subscription(
                event["subscription_id"], event["new_variant_id"]
            )
        except PaymentServiceUnavailableError:
            logger.exception(
                "Transient error attempting to downgrade subscription; will attempt up to %s time(s)",
                len(_ATTEMPT_TIMES),
            )
        except PaymentOperationInternalError:
            pass
        except Exception:
            logger.exception("Failed to downgrade user's subscription")
            return False
        else:
            return True

    return False
