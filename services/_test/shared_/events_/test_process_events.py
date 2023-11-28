from contextlib import contextmanager
from dataclasses import fields
from datetime import timedelta
from typing import Any, cast
from unittest.mock import MagicMock, create_autospec

import pytest

from events.process_events import run_recurring_scheduled_event, run_scheduled_event
from shared.events.context import RunnerContext
from shared.events.model import (
    EventInfo,
    EventNotRetryableError,
    EventType,
    RawRecurringScheduledEvent,
    RawScheduledEvent,
    ScheduledEventStatus,
)
from shared.metrics import MetricsGenerator


def create_dataclass_spec(
    klass: Any, *, spec_set: bool = False, instance: bool = False, **kwargs: Any
):
    klassfields = {field.name: MagicMock(field.type) for field in fields(klass)}
    return create_autospec(
        klass, spec_set=spec_set, instance=instance, **klassfields, **kwargs
    )


_non_retryable_scheduled_event: RawScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": None,
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "lookup_key": "find_me",
}

_retryable_scheduled_event: RawScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": {
        "current_retries": 0,
        "max_retries": 3,
        "strategy": {"type": "fixed", "offset_in_minutes": 1},
    },
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "lookup_key": "find_me",
}

_non_retryable_recurring_scheduled_event: RawRecurringScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": None,
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "disabled": False,
    "recurring": True,
    "ttl": None,
    "lookup_key": "find_me",
}

_retryable_recurring_scheduled_event: RawRecurringScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": {
        "current_retries": 0,
        "max_retries": 3,
        "strategy": {"type": "fixed", "offset_in_minutes": 1},
    },
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "disabled": False,
    "recurring": True,
    "ttl": None,
    "lookup_key": "find_me",
}

_non_retryable_recurring_disabled_scheduled_event: RawRecurringScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": None,
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "disabled": True,
    "recurring": True,
    "ttl": None,
    "lookup_key": "find_me",
}

_retryable_recurring_disabled_scheduled_event: RawRecurringScheduledEvent = {
    "principal_id": "entity_context",
    "sort_key": "event1",
    "fire_date": "2023-11-25T09:22:27Z",
    "started_date": None,
    "completed_date": None,
    "event_type": EventType.NOP,
    "uuid": "1234567890",
    "payload": {"contents": "something"},
    "retry_data": {
        "current_retries": 0,
        "max_retries": 3,
        "strategy": {"type": "fixed", "offset_in_minutes": 1},
    },
    "status": ScheduledEventStatus.SCHEDULED,
    "runtime": None,
    "exception_type": None,
    "enqueue_lock": 0,
    "disabled": True,
    "recurring": True,
    "ttl": None,
    "lookup_key": "find_me",
}


def _success_event_handler(
    _context: RunnerContext, _principal_id: str, _payload: Any, _event_info: EventInfo
) -> bool:
    return True


def _non_retryable_error_event_handler(
    _context: RunnerContext, _principal_id: str, _payload: Any, _event_info: EventInfo
) -> bool:
    raise EventNotRetryableError


def _retryable_error_event_handler(
    _context: RunnerContext, _principal_id: str, _payload: Any, _event_info: EventInfo
) -> bool:
    raise Exception  # noqa: TRY002


def _next_time_handler(
    _context: RunnerContext,
    _event: RawRecurringScheduledEvent,
    *,
    event_ran: bool,  # noqa: ARG001
    event_result: bool | None,  # noqa: ARG001
):
    return timedelta(seconds=60)


@pytest.fixture
def runner_context():
    return create_dataclass_spec(RunnerContext)


@pytest.fixture(scope="session")
def mock_metrics():
    return MagicMock()


@pytest.fixture(scope="session")
def mock_metrics_generator(mock_metrics: MagicMock):
    @contextmanager
    def get_metrics():
        yield mock_metrics

    return get_metrics


# class FakeMetricsContextManager:
#     def __init__(self):
#         self._metrics = MagicMock()

#     def __enter__(self):
#         return self._metrics

#     def __exit__(
#         self,
#         _exc_type: type[BaseException] | None,
#         _exc_val: BaseException | None,
#         _exc_tb: TracebackType | None,
#     ):
#         pass


class TestNonRecurringEventHandling:
    @pytest.mark.parametrize(
        "event",
        [_non_retryable_scheduled_event, _retryable_scheduled_event],
    )
    def test_success(
        self,
        runner_context: RunnerContext,
        event: RawScheduledEvent,
        mock_metrics_generator: MetricsGenerator,
    ):
        event_succeeded, event_retried = run_scheduled_event(
            runner_context,
            event,
            [_success_event_handler],
            mock_metrics_generator,
        )

        assert event_succeeded
        assert not event_retried

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_called_once()
        runner_context_mock.event_manager.mark_event_as_failed.assert_not_called()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_not_called()

    @pytest.mark.parametrize(
        "event",
        [_non_retryable_scheduled_event, _retryable_scheduled_event],
    )
    def test_all_events_with_non_retryable_exception(
        self,
        runner_context: RunnerContext,
        event: RawScheduledEvent,
        mock_metrics_generator: MetricsGenerator,
    ):
        event_succeeded, event_retried = run_scheduled_event(
            runner_context,
            event,
            [_non_retryable_error_event_handler],
            mock_metrics_generator,
        )

        assert not event_succeeded
        assert not event_retried

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_not_called()

    def test_non_retryable_event_with_retryable_exception(
        self,
        runner_context: RunnerContext,
        mock_metrics_generator: MetricsGenerator,
    ):
        event_succeeded, event_retried = run_scheduled_event(
            runner_context,
            _non_retryable_scheduled_event,
            [_retryable_error_event_handler],
            mock_metrics_generator,
        )

        assert not event_succeeded
        assert not event_retried

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_not_called()

    def test_retryable_event_with_retryable_exception(
        self,
        runner_context: RunnerContext,
        mock_metrics_generator: MetricsGenerator,
    ):
        event_succeeded, event_retried = run_scheduled_event(
            runner_context,
            _retryable_scheduled_event,
            [_retryable_error_event_handler],
            mock_metrics_generator,
        )

        assert not event_succeeded
        assert event_retried

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_called_once()
        runner_context_mock.event_manager.schedule_next_event.assert_not_called()


class TestRecurringEventHandling:
    @pytest.mark.parametrize(
        "event",
        [
            _non_retryable_recurring_scheduled_event,
            _retryable_recurring_scheduled_event,
        ],
    )
    def test_success(
        self,
        runner_context: RunnerContext,
        event: RawRecurringScheduledEvent,
        mock_metrics_generator: MetricsGenerator,
    ):
        run_recurring_scheduled_event(
            runner_context,
            event,
            [_success_event_handler],
            _next_time_handler,
            mock_metrics_generator,
        )

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_called_once()
        runner_context_mock.event_manager.mark_event_as_failed.assert_not_called()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_skipped.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_called_once()

    @pytest.mark.parametrize(
        "event",
        [
            _non_retryable_recurring_disabled_scheduled_event,
            _retryable_recurring_disabled_scheduled_event,
        ],
    )
    def test_disabled_events(
        self,
        runner_context: RunnerContext,
        event: RawRecurringScheduledEvent,
        mock_metrics_generator: MetricsGenerator,
    ):
        run_recurring_scheduled_event(
            runner_context,
            event,
            [_success_event_handler],
            _next_time_handler,
            mock_metrics_generator,
        )

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_not_called()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_skipped.assert_called_once()
        runner_context_mock.event_manager.schedule_next_event.assert_called_once()

    @pytest.mark.parametrize(
        "event",
        [
            _non_retryable_recurring_scheduled_event,
            _retryable_recurring_scheduled_event,
        ],
    )
    def test_all_events_with_non_retryable_exception(
        self,
        runner_context: RunnerContext,
        event: RawRecurringScheduledEvent,
        mock_metrics_generator: MetricsGenerator,
    ):
        run_recurring_scheduled_event(
            runner_context,
            event,
            [_non_retryable_error_event_handler],
            _next_time_handler,
            mock_metrics_generator,
        )

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_skipped.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_called_once()

    def test_non_retryable_event_with_retryable_exception(
        self,
        runner_context: RunnerContext,
        mock_metrics_generator: MetricsGenerator,
    ):
        run_recurring_scheduled_event(
            runner_context,
            _non_retryable_recurring_scheduled_event,
            [_retryable_error_event_handler],
            _next_time_handler,
            mock_metrics_generator,
        )

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_skipped.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_called_once()

    def test_retryable_event_with_retryable_exception(
        self,
        runner_context: RunnerContext,
        mock_metrics_generator: MetricsGenerator,
    ):
        run_recurring_scheduled_event(
            runner_context,
            _retryable_recurring_scheduled_event,
            [_retryable_error_event_handler],
            _next_time_handler,
            mock_metrics_generator,
        )

        runner_context_mock = cast(Any, runner_context)
        runner_context_mock.event_manager.mark_event_as_succeeded.assert_not_called()
        runner_context_mock.event_manager.mark_event_as_failed.assert_called_once()
        runner_context_mock.event_manager.retry_event.assert_called_once()
        runner_context_mock.event_manager.mark_event_as_skipped.assert_not_called()
        runner_context_mock.event_manager.schedule_next_event.assert_not_called()
