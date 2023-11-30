from collections.abc import Callable
from datetime import timedelta
import logging
import time

from shared.alerts import send_alarm, send_alert
from shared.date import get_iso_time_string_with_offset
from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.events.subscription import SubscriptionDowngradedEventPayload
from shared.lemonsqueezy.ls import (
    PaymentOperationInternalError,
    PaymentServiceUnavailableError,
)

logger = logging.getLogger(__name__)


def register_event_types():
    return {EventType.SUBSCRIPTION_DOWNGRADED: run_subscription_downgraded_event}


def run_subscription_downgraded_event(
    context: RunnerContext,
    entity_id: str,
    event: SubscriptionDowngradedEventPayload,
    event_info: EventInfo,
) -> bool:
    # TODO: This won't work for teams
    user_info = context.user_manager.get_user(entity_id)

    logger.info(
        "Attempting to downgrade subscription for %s (%s); scheduled attempt %s/%s",
        user_info.email,
        user_info.id,
        event_info.current_attempt,
        event_info.max_attempts,
    )

    downgrade_succeeded = _attempt_with_retries(
        lambda: context.lemonsqueezy_adapter.downgrade_subscription(
            event["subscription_id"], event["new_variant_id"]
        ),
        "downgrade",
    )

    if not downgrade_succeeded and not event_info.is_retryable:
        error_message = f"Failed to downgrade the subscription for {user_info.email} ({user_info.id}) within Lemonsqueezy; will pause it as a fallback so the user doesn't get charged for the incorrect subscription"
        send_alert(error_message)
        logger.error(error_message)

        pause_succeeded = _attempt_with_retries(
            lambda: context.lemonsqueezy_adapter.pause_subscription(
                event["subscription_id"],
                mode="free",
                resumes_at=get_iso_time_string_with_offset(timedelta(days=7)),
            ),
            "pause",
        )

        if pause_succeeded:
            _send_subscription_paused_email(context, user_info.email)
        else:
            error_message = f"The subscription cancelation attempt for {user_info.email} ({user_info.id}) also failed; will attempt to cancel it as a second fallback"
            send_alert(error_message)
            logger.error(error_message)

            cancel_succeeded = _attempt_with_retries(
                lambda: context.lemonsqueezy_adapter.cancel_subscription(
                    event["subscription_id"]
                ),
                "cancel",
            )

            if cancel_succeeded:
                _send_subscription_canceled_email(context, user_info.email)
            else:
                error_message = f"Could not cancel the subscription for {user_info.email} ({user_info.id}); manual intervention is needed"
                _send_oh_shit_email(context, user_info.email)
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


def _send_subscription_paused_email(context: RunnerContext, email_address: str):
    pass


def _send_subscription_canceled_email(context: RunnerContext, email_address: str):
    pass


def _send_oh_shit_email(context: RunnerContext, entity_id: str):
    pass
