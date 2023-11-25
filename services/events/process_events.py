from datetime import timedelta
import logging

from shared.alerts import send_alarm
from shared.events.context import EventHandler, NextEventTimeHandler, RunnerContext
from shared.events.model import (
    EventNotRetryableError,
    EventResult,
    RawEvent,
    RawRecurringScheduledEvent,
    RawScheduledEvent,
)
from shared.metrics import MetricConstants, MetricsLogger, Timer
from shared.util import get_iso_time_string

logger = logging.getLogger(__name__)


def run_event(
    context: RunnerContext,
    event: RawEvent,
    handler: EventHandler,
    metrics: MetricsLogger,
):
    metrics.put_dimensions(
        {MetricConstants.OPERATION: "RunEvent", "EventType": event["event_type"]}
    )
    metrics.set_property(MetricConstants.PRINCIPAL_ID, event["principal_id"])
    metrics.set_property("TraceUuid", event["uuid"])
    metrics.set_property(MetricConstants.METHOD_NAME, handler.__name__)
    metrics.put_metric(MetricConstants.COUNT, 1)

    start_time = get_iso_time_string()

    try:
        with Timer() as timer:
            success = handler(context, event["principal_id"], event["payload"])
    except Exception as e:
        metrics.put_metric("UnhandledFailure", 1)
        metrics.set_property("ExceptionType", e.__class__.__name__)
        raise
    else:
        metrics.put_metric(
            MetricConstants.DURATION,
            timer.elapsed_time_in_milliseconds,
            MetricConstants.MILLISECONDS,
        )
        end_time = get_iso_time_string()
        if success:
            metrics.put_metric(MetricConstants.SUCCESS, 1)
        else:
            metrics.put_metric(MetricConstants.FAILURE, 1)

    return EventResult(
        success,
        start_time=start_time,
        end_time=end_time,
        runtime=timer.elapsed_time_in_milliseconds,
    )


# We never want to use the DLQ for scheduled events because they have their own retry mechanism
def run_scheduled_event(
    context: RunnerContext,
    event: RawScheduledEvent,
    handler: EventHandler,
    metrics: MetricsLogger,
):
    # TODO: Deal with this case, make sure it actually works
    # lock_succeeded = context.event_manager.lock_scheduled_event(event)
    # if not lock_succeeded:
    #     logger.warning(
    #         "Scheduled event was updated or deleted before running: %s", event
    #     )
    #     return False, False

    failure_exception = None
    retry_permitted = True

    try:
        result = run_event(context, event, handler, metrics)
    except EventNotRetryableError:
        retry_permitted = False
        result = EventResult(False, start_time="", end_time="", runtime=0)
    except Exception as e:
        logger.exception("Failed to run event with body: %s", event)
        result = EventResult(False, start_time="", end_time="", runtime=0)
        failure_exception = e

    if result.success:
        context.event_manager.mark_event_as_succeeded(event, result)
    else:
        context.event_manager.mark_event_as_failed(
            event, result, exception=failure_exception
        )

    event_is_retryable = event["retry_data"] is not None

    if not result.success and event_is_retryable and retry_permitted:
        context.event_manager.retry_event(event, timedelta(minutes=1))
        return False, True
    elif not result.success and not event_is_retryable:
        logger.error(
            "A scheduled event failed to complete, and it's not retryable: %s", event
        )
        send_alarm(
            f"A scheduled event failed to complete, and it's not retryable: {event}"
        )
        return False, False
    elif not result.success and event_is_retryable and not retry_permitted:
        logger.error(
            "A scheduled event failed to complete, and it's retry is not permitted: %s",
            event,
        )
        send_alarm(
            f"A scheduled event failed to complete, and it's retry is not permitted:: {event}"
        )
        return False, False

    return True, False


def run_recurring_scheduled_event(
    context: RunnerContext,
    event: RawRecurringScheduledEvent,
    handler: EventHandler,
    next_time_handler: NextEventTimeHandler,
    metrics: MetricsLogger,
):
    if event["disabled"]:
        event_ran = False
        context.event_manager.mark_event_as_skipped(event)
        event_succeeded = False
        event_retried = False
    else:
        event_ran = True
        event_succeeded, event_retried = run_scheduled_event(
            context, event, handler, metrics
        )

    if not event_retried:
        next_event_delta = next_time_handler(
            context, event, event_ran, event_succeeded if event_ran else None
        )
        if next_event_delta:
            context.event_manager.schedule_next_event(event, next_event_delta)
