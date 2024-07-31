from collections.abc import Callable
import logging
import time

from shared.alerts import send_alarm, send_alert
from shared.date import get_iso_time_string
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.events.subscription import SubscriptionDowngradedEventPayload
from shared.lemonsqueezy.ls import (
    PaymentOperationInternalError,
    PaymentServiceUnavailableError,
)

logger = logging.getLogger(__name__)


def register_event_types():
    return {
        EventType.EXECUTE_SUBSCRIPTION_DOWNGRADE: run_scheduled_subscription_downgrade,
        EventType.ACCOUNT_LIMIT_CHANGE_ALERT: send_account_limit_alert_if_necessary,
    }


def run_scheduled_subscription_downgrade(
    context: RunnerContext,
    entity_id: str,
    event: SubscriptionDowngradedEventPayload,
    event_info: EventInfo,
) -> bool:
    # TODO: This won't work for teams
    user_info = context.user_manager.get_user(entity_id)

    logger.info(
        "Attempting to downgrade subscription for %s (%s); scheduled attempt %s/%s (%s)",
        user_info.email,
        user_info.id,
        event_info.current_attempt,
        event_info.max_attempts,
        get_iso_time_string(),
    )

    downgrade_succeeded = _attempt_with_retries(
        lambda: context.lemonsqueezy_adapter.downgrade_subscription(
            event["subscription_id"], event["new_variant_id"]
        ),
        "downgrade",
    )

    if not downgrade_succeeded and not event_info.is_retryable:
        error_message = f"Failed to downgrade the subscription for {user_info.email} ({user_info.id}) within Lemonsqueezy; will cancel it as a fallback so the user doesn't get charged for the incorrect subscription"
        send_alert(error_message)
        logger.error(error_message)

        cancel_succeeded = _attempt_with_retries(
            lambda: context.lemonsqueezy_adapter.cancel_subscription(
                event["subscription_id"]
            ),
            "cancel",
        )

        if cancel_succeeded:
            logger.info("Cancelation succeeded")
            context.email_sender.enqueue_email(
                template={
                    "type": "subscription-downgrade-failed",
                },
                recipient_email=user_info.email,
                recipient_name=user_info.name,
                config_set_name="Notification",
            )
        else:
            error_message = f"Could not cancel the subscription for {user_info.email} ({user_info.id}); manual intervention is needed"
            context.email_sender.enqueue_email(
                template={
                    "type": "subscription-downgrade-fallback-failed",
                },
                recipient_email=user_info.email,
                recipient_name=user_info.name,
                config_set_name="Notification",
            )
            send_alarm(error_message)
            logger.critical(error_message)

    return downgrade_succeeded


# This is my KISS exponential backoff.
# We shouldn't wait for more than 3 seconds because the lambda has a timeout of 30s, and the service
# blocks on time.sleep. When we move to async/await, we can use a real exponential backoff since
# sleep only blocks one task.
_ATTEMPT_TIMES = [0, 1, 3]


def _attempt_with_retries(operation: Callable[[], None], operation_name: str):
    for index, attempt_wait_time in enumerate(_ATTEMPT_TIMES):
        if attempt_wait_time > 0:
            time.sleep(attempt_wait_time)
        try:
            operation()
        except PaymentServiceUnavailableError:
            logger.exception(
                "Transient error attempting to %s subscription; attempt %s; will attempt up to %s time(s)",
                operation_name,
                index,
                len(_ATTEMPT_TIMES),
            )
        except PaymentOperationInternalError:
            logger.exception(
                "Encountered a client error when attempting to process a subscription %s; this is probably an implementation error",
                operation_name,
            )
            return False
        except Exception:
            logger.exception(
                "Encountered an unknown exception while attempting to process a subscription %s",
                operation_name,
            )
            return False
        else:
            return True

    logger.error(
        "Ran out of attempts for %s subscription; tried %s times",
        operation_name,
        len(_ATTEMPT_TIMES),
    )
    return False


def send_account_limit_alert_if_necessary(
    context: RunnerContext,
    entity_id: str,
    event: SubscriptionDowngradedEventPayload,
    event_info: EventInfo,
) -> bool:
    return True
