from collections.abc import Callable, Iterable, Mapping
from datetime import datetime, timedelta
import logging
from typing import Any

from shared.date import get_epoch_with_offset, get_iso_time_string, now
from shared.dynamo import ConditionError, DynamoAdapter, DynamoKey
from shared.dynamo_expression import LteExpression
from shared.error import PreconditionError
from shared.events.model import (  # SystemEventCore,; SystemEventType,
    EventCore,
    EventResult,
    EventType,
    RawEvent,
    RawEvents,
    RawRecurringScheduledEvent,
    RawScheduledEvent,
    RetryInfo,
    ScheduledEventStatus,
)
from shared.sqs import SqsAdapter
from shared.util import make_short_uuid

_AnyDict = Mapping[str, Any]


_SYSTEM_PRINCIPAL_ID = "system"

logger = logging.getLogger(__name__)


class EventManager:
    def __init__(self, queue_adapter: SqsAdapter, table_adapter: DynamoAdapter):
        self._queue_adapter = queue_adapter
        self._table_adapter = table_adapter

    def run_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, EventType],
        *,
        delay_in_seconds: int = 0,
    ):
        self._run_event(principal_id, event, delay_in_seconds)

    def batch_run_events(
        self,
        principal_id_getter: Callable[[EventCore[_AnyDict, EventType]], str],
        events: Iterable[EventCore[_AnyDict, EventType]],
    ):
        self._queue_adapter.batch_enqueue(
            [
                {"message": _make_raw_event(principal_id_getter(event), event)}
                for event in events
            ]
        )

    # def run_system_event(self, event: SystemEventCore[_AnyDict, SystemEventType]):
    #     self._run_event(_SYSTEM_PRINCIPAL_ID, event)

    def _run_event(
        self, principal_id: str, event: EventCore[_AnyDict, Any], delay_in_seconds: int
    ):
        self._queue_adapter.enqueue(
            _make_raw_event(principal_id, event), delay_in_seconds=delay_in_seconds
        )

    def schedule_single_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, EventType],
        fire_date: datetime,
    ):
        # TODO: Assert cleaned_fire_date is in the future
        cleaned_fire_date = fire_date.replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(cleaned_fire_date)
        short_uuid = make_short_uuid()
        sort_key = f"{event['event_type']}_{iso_date}_{short_uuid}"
        raw_scheduled_event: RawScheduledEvent = {
            "principal_id": principal_id,
            "sort_key": sort_key,
            "fire_date": iso_date,
            "started_date": None,
            "completed_date": None,
            "event_type": event["event_type"],
            "uuid": short_uuid,
            "payload": event["payload"],
            "retry_data": None,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "exception_type": None,
            "enqueue_lock": 0,
        }
        self._table_adapter.write(raw_scheduled_event)

    def schedule_recurring_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, EventType],
        first_fire_date: datetime,
    ):
        # TODO: Assert cleaned_fire_date is in the future
        cleaned_fire_date = first_fire_date.replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(cleaned_fire_date)
        short_uuid = make_short_uuid()
        sort_key = f"{event['event_type']}_{iso_date}_{short_uuid}"
        raw_scheduled_event: RawRecurringScheduledEvent = {
            "principal_id": principal_id,
            "sort_key": sort_key,
            "fire_date": iso_date,
            "started_date": None,
            "completed_date": None,
            "ttl": None,
            "event_type": event["event_type"],
            "uuid": short_uuid,
            "payload": event["payload"],
            "retry_data": None,
            "disabled": False,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "exception_type": None,
            "recurring": True,
            "enqueue_lock": 0,
        }
        self._table_adapter.write(raw_scheduled_event)

    # def schedule_system_event(
    #     self,
    #     sort_identifier: str,
    #     event: SystemEventCore[_AnyDict, SystemEventType],
    #     first_fire_date: datetime,
    # ):
    #     # Scheduled system events use a constant sort key so that events aren't duplicated (as long as they have the
    #     # same event_type and sort_identifier). A good example use case for this is in the indexing service. It becomes
    #     # impossible to have 2 scheduled events indexing the exact same subreddit. The side effect of the constant sort
    #     # key is that previous system event records aren't retained in the table.
    #     sort_key = f"{event['event_type']}_{sort_identifier}"
    #     return self._schedule_event(
    #         principal_id=_SYSTEM_PRINCIPAL_ID,
    #         sort_key=sort_key,
    #         event=event,
    #         first_fire_date=first_fire_date,
    #     )

    def lock_scheduled_event(self, event: RawScheduledEvent):
        try:
            self._table_adapter.increment(
                {"name": "principal_id", "value": event["principal_id"]},
                {"name": "sort_key", "value": event["sort_key"]},
                "enqueue_lock",
                strict_update=True,
            )
        except ConditionError:
            return False

        return True

    def delete_scheduled_event(self, principal_id: str, sort_key: str):
        try:
            self._table_adapter.delete_conditionally(
                {"name": "principal_id", "value": principal_id},
                {"name": "sort_key", "value": sort_key},
                condition=LteExpression("enqueue_lock", 0),
            )
        except ConditionError:
            raise EventAlreadyEnqueuedError

    def mark_event_as_succeeded(
        self, event: RawScheduledEvent | RawRecurringScheduledEvent, result: EventResult
    ):
        self._table_adapter.update(
            **_make_keys(event["principal_id"], event["sort_key"]),
            merge_maps=False,
            strict_update=False,
            values_to_update={
                "ttl": get_epoch_with_offset(timedelta(days=30)),
                "started_date": result.start_time,
                "completed_date": result.end_time,
                "status": ScheduledEventStatus.SUCCEEDED,
                "runtime": result.runtime,
            },
        )

    def mark_event_as_failed(
        self,
        event: RawScheduledEvent | RawRecurringScheduledEvent,
        result: EventResult,
        *,
        exception: Exception | None = None,
    ):
        keys: dict[str, Any] = _make_keys(event["principal_id"], event["sort_key"])
        logger.error("Event failed; reference keys [%s]", keys)
        if exception:
            self._table_adapter.update(
                **keys,
                values_to_update={
                    "ttl": get_epoch_with_offset(timedelta(days=90)),
                    "status": ScheduledEventStatus.ERROR,
                    "exception_type": exception.__class__.__name__,
                },
            )
        else:
            self._table_adapter.update(
                **keys,
                values_to_update={
                    "ttl": get_epoch_with_offset(timedelta(days=90)),
                    "started_date": result.start_time,
                    "completed_date": result.end_time,
                    "status": ScheduledEventStatus.FAILED,
                    "runtime": result.runtime,
                },
            )

    def mark_event_as_skipped(self, event: RawRecurringScheduledEvent):
        self._table_adapter.update(
            **_make_keys(event["principal_id"], event["sort_key"]),
            merge_maps=False,
            strict_update=False,
            values_to_update={
                "ttl": get_epoch_with_offset(timedelta(days=30)),
                "status": ScheduledEventStatus.SKIPPED,
            },
        )

    def schedule_next_event(self, event: RawRecurringScheduledEvent, offset: timedelta):
        new_date = (now() + offset).replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(new_date)
        short_uuid = make_short_uuid()
        if event["principal_id"] == _SYSTEM_PRINCIPAL_ID:
            sort_key = event["sort_key"]
        else:
            sort_key = f"{event['event_type']}_{iso_date}_{short_uuid}"
        if (retry_data := event["retry_data"]) is not None:
            new_retry_data: RetryInfo | None = {
                "current_retries": 0,
                "max_retries": retry_data["max_retries"],
            }
        else:
            new_retry_data = None
        raw_scheduled_event: RawRecurringScheduledEvent = {
            "principal_id": event["principal_id"],
            "sort_key": sort_key,
            "fire_date": iso_date,
            "started_date": None,
            "completed_date": None,
            "ttl": None,
            "event_type": event["event_type"],
            "uuid": short_uuid,
            "payload": event["payload"],
            "retry_data": new_retry_data,
            "disabled": False,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "exception_type": None,
            "recurring": True,
            "enqueue_lock": 0,
        }
        self._table_adapter.write(raw_scheduled_event)

    def retry_event(
        self, event: RawScheduledEvent | RawRecurringScheduledEvent, offset: timedelta
    ):
        # TODO: Support exp backoff using the offset with the current retry count vs the max
        new_date = (now() + offset).replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(new_date)
        short_uuid = event["uuid"]
        if event["principal_id"] == _SYSTEM_PRINCIPAL_ID:
            sort_key = event["sort_key"]
        else:
            sort_key = f"{event['event_type']}_{iso_date}_{short_uuid}"
        if not (retry_data := event["retry_data"]):
            error_message = (
                "Attempting to reschedule an event that doesn't support retries"
            )
            raise PreconditionError(error_message)
        if recurring_event := is_recurring_scheduled_event(event):
            self._retry_recurring_event(
                recurring_event, sort_key, iso_date, short_uuid, retry_data
            )
        else:
            self._retry_event(event, sort_key, iso_date, short_uuid, retry_data)

    def _retry_event(
        self,
        event: RawScheduledEvent,
        sort_key: str,
        fire_date: str,
        uuid: str,
        retry_data: RetryInfo,
    ):
        raw_scheduled_event: RawScheduledEvent = {
            "principal_id": event["principal_id"],
            "sort_key": sort_key,
            "fire_date": fire_date,
            "started_date": None,
            "completed_date": None,
            "event_type": event["event_type"],
            "uuid": uuid,
            "payload": event["payload"],
            "retry_data": {
                "current_retries": retry_data["current_retries"] + 1,
                "max_retries": retry_data["max_retries"],
            },
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "exception_type": None,
            "enqueue_lock": 0,
        }
        self._table_adapter.write(raw_scheduled_event)

    def _retry_recurring_event(
        self,
        event: RawRecurringScheduledEvent,
        sort_key: str,
        fire_date: str,
        uuid: str,
        retry_data: RetryInfo,
    ):
        raw_scheduled_event: RawRecurringScheduledEvent = {
            "principal_id": event["principal_id"],
            "sort_key": sort_key,
            "fire_date": fire_date,
            "started_date": None,
            "completed_date": None,
            "ttl": None,
            "event_type": event["event_type"],
            "uuid": uuid,
            "payload": event["payload"],
            "retry_data": {
                "current_retries": retry_data["current_retries"] + 1,
                "max_retries": retry_data["max_retries"],
            },
            "disabled": False,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "exception_type": None,
            "recurring": event["recurring"],
            "enqueue_lock": 0,
        }
        self._table_adapter.write(raw_scheduled_event)


def _make_keys(pkey_value: str, skey_value: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": "principal_id", "value": pkey_value},
        "sort_key": {"name": "sort_key", "value": skey_value},
    }


def _make_raw_event(
    principal_id: str,
    event: EventCore[_AnyDict, Any],
):
    raw_event: RawEvent = {
        "principal_id": principal_id,
        "event_type": event["event_type"],
        "payload": event["payload"],
        "uuid": make_short_uuid(),
    }
    return raw_event


class EventError(Exception):
    pass


class EventAlreadyEnqueuedError(EventError):
    pass


def is_recurring_scheduled_event(event: RawEvents) -> RawRecurringScheduledEvent | None:
    if "sort_key" in event and "recurring" in event:
        return event
    return None


def is_scheduled_event(event: RawEvents) -> RawScheduledEvent | None:
    if "sort_key" in event:
        return event
    return None
