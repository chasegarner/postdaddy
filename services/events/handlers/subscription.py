import logging

from shared.alerts import send_alarm, send_alert
from shared.events.context import RunnerContext
from shared.events.model import EventType
from shared.events.subscription import SubscriptionDowngradedEventPayload
from shared.lemonsqueezy.ls import PaymentServiceUnavailableError

logger = logging.getLogger(__name__)


# TODO: If the service is not available, retry up to 3 times, exponntial backoff


def register_event_types():
    return {EventType.SUBSCRIPTION_DOWNGRADED: run_subscription_downgraded_event}


def run_subscription_downgraded_event(
    context: RunnerContext, _entity_id: str, event: SubscriptionDowngradedEventPayload
) -> bool:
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


def _attempt_downgrade(
    context: RunnerContext, event: SubscriptionDowngradedEventPayload
):
    try:
        context.lemonsqueezy_adapter.downgrade_subscription(
            event["subscription_id"], event["new_variant_id"]
        )
    except PaymentServiceUnavailableError:
        # Retry with exp backoff
        pass
    except Exception:
        # Fail entire because it's not a known retryable exception
        logger.exception("Failed to downgrade")
        pass


def _cancel_as_fallback():
    pass
