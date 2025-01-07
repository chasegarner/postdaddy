import logging
from typing import Final

from shared.alerts import send_alarm
from shared.date import get_iso_time_string
from shared.events.context import EventHandler, NextEventTimeHandler, RunnerContext
from shared.events.model import (
    EventInfo,
    EventResult,
    RawEvent,
    RawEvents,
    RawRecurringScheduledEvent,
    RawScheduledEvent,
)
from shared.metrics import MetricConstants, MetricsGenerator, Timer

logger: Final = logging.getLogger(__name__)


def run_one_time_event(
    context: RunnerContext,
    event: RawEvent,
    handlers: list[EventHandler],
    metrics_generator: MetricsGenerator,
):
    result = _run_event(context, event, handlers, metrics_generator)

    event_is_retryable = event["retry_data"] is not None and (
        event["retry_data"]["current_retries"] < event["retry_data"]["max_retries"]
    )

    if not result.success and event_is_retryable:
        context.event_manager.retry_one_time_event(event)


def _run_event(
    context: RunnerContext,
    event: RawEvents,
    handlers: list[EventHandler],
    metrics_generator: MetricsGenerator,
):
    overall_start_time = get_iso_time_string()
    overall_success = True

    with Timer() as overall_timer:
        for handler in handlers:
            with metrics_generator() as metrics:
                metrics.put_dimensions(
                    {
                        MetricConstants.OPERATION: "RunEvent",
                        "EventType": event["event_type"],
                        MetricConstants.METHOD_NAME: handler.__name__,
                    }
                )
                metrics.set_property(
                    MetricConstants.PRINCIPAL_ID, event["principal_id"]
                )
                metrics.set_property("TraceUuid", event["uuid"])
                metrics.set_property(MetricConstants.METHOD_NAME, handler.__name__)
                metrics.put_metric(MetricConstants.COUNT, 1)

                event_info = EventInfo(
                    is_retryable=_is_event_retryable(event),
                    current_attempt=(
                        int(event["retry_data"]["current_retries"])
                        if event["retry_data"] is not None
                        else 0
                    ),
                    max_attempts=(
                        int(event["retry_data"]["max_retries"])
                        if event["retry_data"] is not None
                        else 1
                    ),
                )

                try:
                    with Timer() as single_handler_timer:
                        success = handler(
                            context, event["principal_id"], event["payload"], event_info
                        )
                except Exception as e:
                    logger.exception(
                        "For event with type %s, method %s failed with an unhandled exception; event body %s",
                        event["event_type"],
                        handler.__name__,
                        event,
                    )
                    overall_success = False
                    metrics.put_metric("UnhandledFailure", 1)
                    metrics.set_property("ExceptionType", e.__class__.__name__)
                else:
                    metrics.put_metric(
                        MetricConstants.DURATION,
                        single_handler_timer.elapsed_time_in_milliseconds,
                        MetricConstants.MILLISECONDS,
                    )
                    if success:
                        metrics.put_metric(MetricConstants.SUCCESS, 1)
                    else:
                        overall_success = False
                        metrics.put_metric(MetricConstants.FAILURE, 1)

        return EventResult(
            success=overall_success,
            start_time=overall_start_time,
            end_time=get_iso_time_string(),
            runtime=overall_timer.elapsed_time_in_milliseconds,
        )


def run_scheduled_event(
    context: RunnerContext,
    event: RawScheduledEvent,
    handlers: list[EventHandler],
    metrics_generator: MetricsGenerator,
):
    result = _run_event(context, event, handlers, metrics_generator)

    if result.success:
        context.event_manager.mark_event_as_succeeded(event, result)
    else:
        context.event_manager.mark_event_as_failed(event, result)

    event_is_retryable = _is_event_retryable(event)

    if not result.success and event_is_retryable:
        context.event_manager.retry_event(event)
        return False, True
    elif not result.success and not event_is_retryable:
        logger.error(
            "A scheduled event failed to complete, and it's not retryable or has run out of retries: %s",
            event,
        )
        send_alarm(
            f"A scheduled event failed to complete, and it's not retryable or has run out of retries: {event}"
        )
        return False, False

    return True, False


def run_recurring_scheduled_event(
    context: RunnerContext,
    event: RawRecurringScheduledEvent,
    handlers: list[EventHandler],
    next_time_handler: NextEventTimeHandler,
    metrics_generator: MetricsGenerator,
):
    if event["disabled"]:
        event_ran = False
        context.event_manager.mark_event_as_skipped(event)
        event_succeeded = False
        event_retried = False
    else:
        event_ran = True
        event_succeeded, event_retried = run_scheduled_event(
            context, event, handlers, metrics_generator
        )

    if not event_retried:
        next_event_delta = next_time_handler(
            context,
            event,
            event_ran=event_ran,
            event_result=event_succeeded if event_ran else None,
        )
        if next_event_delta:
            context.event_manager.schedule_next_event(event, next_event_delta)


def _is_event_retryable(event: RawEvents):
    return event["retry_data"] is not None and (
        event["retry_data"]["current_retries"] < event["retry_data"]["max_retries"]
    )
