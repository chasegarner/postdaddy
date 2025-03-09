from collections.abc import Callable, Iterable, Mapping
from datetime import datetime, timedelta
import logging
import math
import random
from typing import Any, Final, ReadOnly, TypedDict, cast

from shared.aws.dynamo import ConditionError, DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.aws.dynamo_expression import LteExpression
from shared.aws.sqs import SqsAdapter
from shared.date import get_epoch_with_offset, get_iso_time_string, now
from shared.error import PreconditionError
from shared.events.model import (
    EventCore,
    EventResult,
    EventType,
    RawEvent,
    RawEvents,
    RawRecurringScheduledEvent,
    RawScheduledEvent,
    RetryStrategy,
    ScheduledEventStatus,
    ScheduledRetryInfo,
)
from shared.util import make_short_uuid

_AnyDict = Mapping[str, Any]


_SYSTEM_PRINCIPAL_ID: Final = "system"
_MINIMUM_DELAY: Final = timedelta(minutes=2)

logger: Final = logging.getLogger(__name__)


class OneTimeRetryConfig(TypedDict):
    max_retries: ReadOnly[int]
    # delay_in_seconds: ReadOnly[NotRequired[int]]


class ScheduledRetryConfig(TypedDict):
    max_retries: ReadOnly[int]
    strategy: ReadOnly[RetryStrategy]


class EventManager:
    def __init__(self, queue_adapter: SqsAdapter, table_adapter: DynamoAdapter):
        self._queue_adapter = queue_adapter
        self._table_adapter = table_adapter

    def run_event(
        self,
        principal_id: str,
        event: EventCore[Any, Any],
        *,
        delay_in_seconds: int = 0,
        retry_config: OneTimeRetryConfig | None,
    ):
        self._run_event(principal_id, event, delay_in_seconds, retry_config)

    def batch_run_events(
        self,
        principal_id_getter: Callable[[EventCore[Any, Any]], str],
        events: Iterable[EventCore[Any, Any]],
    ):
        self._queue_adapter.batch_enqueue(
            [
                {"message": _make_raw_event(principal_id_getter(event), event, None)}
                for event in events
            ]
        )

    # def run_system_event(self, event: SystemEventCore[_AnyDict, SystemEventType]):
    #     self._run_event(_SYSTEM_PRINCIPAL_ID, event)

    def _run_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, EventType],
        delay_in_seconds: int,
        retry_config: OneTimeRetryConfig | None,
    ):
        self._queue_adapter.enqueue(
            _make_raw_event(principal_id, event, retry_config),
            delay_in_seconds=delay_in_seconds,
        )

    def schedule_single_event(
        self,
        principal_id: str,
        event: EventCore[Any, Any],
        fire_date: datetime,
        *,
        retry_config: ScheduledRetryConfig | None = None,
    ):
        # TODO: Assert cleaned_fire_date is in the future
        cleaned_fire_date = fire_date.replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(cleaned_fire_date)
        internal_uuid = make_short_uuid()
        lookup_key_prefix = make_short_uuid()
        sort_key = _make_scheduled_event_sort_key_value(
            event["event_type"], iso_date, internal_uuid
        )
        raw_scheduled_event: RawScheduledEvent = {
            "principal_id": principal_id,
            "sort_key": sort_key,
            "fire_date": iso_date,
            "started_date": None,
            "completed_date": None,
            "event_type": event["event_type"],
            "uuid": internal_uuid,
            "payload": event["payload"],
            "retry_data": (
                {
                    "current_retries": 0,
                    "max_retries": retry_config["max_retries"],
                    "strategy": retry_config["strategy"],
                }
                if retry_config is not None
                else None
            ),
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "enqueue_lock": 0,
            "lookup_key": f"{lookup_key_prefix}_{iso_date}",
        }
        self._table_adapter.write(raw_scheduled_event)
        return lookup_key_prefix

    def schedule_recurring_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, EventType],
        first_fire_date: datetime,
        *,
        retry_config: ScheduledRetryConfig | None = None,
    ):
        # TODO: Assert cleaned_fire_date is in the future
        cleaned_fire_date = first_fire_date.replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(cleaned_fire_date)
        internal_uuid = make_short_uuid()
        lookup_key_prefix = make_short_uuid()
        sort_key = _make_scheduled_event_sort_key_value(
            event["event_type"], iso_date, internal_uuid
        )
        raw_scheduled_event: RawRecurringScheduledEvent = {
            "principal_id": principal_id,
            "sort_key": sort_key,
            "fire_date": iso_date,
            "started_date": None,
            "completed_date": None,
            "ttl": None,
            "event_type": event["event_type"],
            "uuid": internal_uuid,
            "payload": event["payload"],
            "retry_data": (
                {
                    "current_retries": 0,
                    "max_retries": retry_config["max_retries"],
                    "strategy": retry_config["strategy"],
                }
                if retry_config is not None
                else None
            ),
            "disabled": False,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "recurring": True,
            "enqueue_lock": 0,
            "lookup_key": f"{lookup_key_prefix}_{iso_date}",
        }
        self._table_adapter.write(raw_scheduled_event)
        return lookup_key_prefix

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

    def delete_scheduled_event(self, principal_id: str, event_lookup_key: str):
        results = self._table_adapter.query(
            QueryArgsBuilder(
                {"name": "principal_id", "value": principal_id},
                1,
                index_name="ByLookupKey",
                ascending=False,
            ).begins_with("lookup_key", event_lookup_key)
        )
        try:
            result = cast(RawScheduledEvent, results["Items"][0])
        except Exception:
            raise EventNotFoundError

        try:
            self._table_adapter.delete_conditionally(
                {"name": "principal_id", "value": principal_id},
                {"name": "sort_key", "value": result["sort_key"]},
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
    ):
        keys: dict[str, Any] = _make_keys(event["principal_id"], event["sort_key"])
        logger.error("Event failed; reference keys [%s]", keys)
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
            sort_key = _make_scheduled_event_sort_key_value(
                event["event_type"], iso_date, short_uuid
            )
        if (retry_data := event["retry_data"]) is not None:
            new_retry_data: ScheduledRetryInfo | None = {
                "current_retries": 0,
                "max_retries": retry_data["max_retries"],
                "strategy": retry_data["strategy"],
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
            "recurring": True,
            "enqueue_lock": 0,
            "lookup_key": event["lookup_key"],
        }
        self._table_adapter.write(raw_scheduled_event)

    def retry_one_time_event(self, event: RawEvent):
        if event["retry_data"] is None:
            error_message = "Attemping to retry a one-time event that isn't retryable"
            raise PreconditionError(error_message)
        next_event: RawEvent = {
            **event,
            "retry_data": {
                "current_retries": event["retry_data"]["current_retries"] + 1,
                "max_retries": event["retry_data"]["max_retries"],
            },
        }
        self._queue_adapter.enqueue(next_event)

    def retry_event(self, event: RawScheduledEvent | RawRecurringScheduledEvent):
        if not event["retry_data"]:
            error_message = "Attempting to retry a non-retryable event"
            raise PreconditionError(error_message)
        if event["retry_data"]["strategy"]["type"] == "fixed":
            new_date = now() + timedelta(
                minutes=int(event["retry_data"]["strategy"]["offset_in_minutes"])
            )
        else:
            new_date = now() + timedelta(
                minutes=math.floor(
                    get_exponential_backoff_interval(
                        int(event["retry_data"]["current_retries"]),
                        min_delay=int(
                            event["retry_data"]["strategy"]["maximum_delay_in_minutes"]
                        ),
                        max_delay=int(
                            event["retry_data"]["strategy"]["maximum_delay_in_minutes"]
                        ),
                    )
                )
            )
        new_date = (new_date + _MINIMUM_DELAY).replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(new_date)
        internal_uuid = event["uuid"]
        lookup_key_prefix = event["lookup_key"].split("_")[0]
        if event["principal_id"] == _SYSTEM_PRINCIPAL_ID:
            sort_key = event["sort_key"]
        else:
            sort_key = _make_scheduled_event_sort_key_value(
                event["event_type"], iso_date, internal_uuid
            )
        if not (retry_data := event["retry_data"]):
            error_message = (
                "Attempting to reschedule an event that doesn't support retries"
            )
            raise PreconditionError(error_message)
        if recurring_event := is_recurring_scheduled_event(event):
            self._retry_recurring_event(
                recurring_event,
                sort_key,
                iso_date,
                internal_uuid,
                lookup_key_prefix,
                retry_data,
            )
        else:
            self._retry_event(
                event, sort_key, iso_date, internal_uuid, lookup_key_prefix, retry_data
            )

    def _retry_event(
        self,
        event: RawScheduledEvent,
        sort_key: str,
        fire_date: str,
        internal_uuid: str,
        lookup_key_prefix: str,
        retry_data: ScheduledRetryInfo,
    ):
        raw_scheduled_event: RawScheduledEvent = {
            "principal_id": event["principal_id"],
            "sort_key": sort_key,
            "fire_date": fire_date,
            "started_date": None,
            "completed_date": None,
            "event_type": event["event_type"],
            "uuid": internal_uuid,
            "payload": event["payload"],
            "retry_data": {
                "current_retries": retry_data["current_retries"] + 1,
                "max_retries": retry_data["max_retries"],
                "strategy": retry_data["strategy"],
            },
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "enqueue_lock": 0,
            "lookup_key": f"{lookup_key_prefix}_{fire_date}",
        }
        self._table_adapter.write(raw_scheduled_event)

    def _retry_recurring_event(
        self,
        event: RawRecurringScheduledEvent,
        sort_key: str,
        fire_date: str,
        internal_uuid: str,
        lookup_key_prefix: str,
        retry_data: ScheduledRetryInfo,
    ):
        raw_scheduled_event: RawRecurringScheduledEvent = {
            "principal_id": event["principal_id"],
            "sort_key": sort_key,
            "fire_date": fire_date,
            "started_date": None,
            "completed_date": None,
            "ttl": None,
            "event_type": event["event_type"],
            "uuid": internal_uuid,
            "payload": event["payload"],
            "retry_data": {
                "current_retries": retry_data["current_retries"] + 1,
                "max_retries": retry_data["max_retries"],
                "strategy": retry_data["strategy"],
            },
            "disabled": False,
            "status": ScheduledEventStatus.SCHEDULED,
            "runtime": None,
            "recurring": event["recurring"],
            "enqueue_lock": 0,
            "lookup_key": f"{lookup_key_prefix}_{fire_date}",
        }
        self._table_adapter.write(raw_scheduled_event)


def _make_keys(pkey_value: str, skey_value: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": "principal_id", "value": pkey_value},
        "sort_key": {"name": "sort_key", "value": skey_value},
    }


def _make_scheduled_event_sort_key_value(
    event_type: EventType, fire_date: str, event_uuid: str
):
    return f"event_{event_type}_{fire_date}_{event_uuid}"


def _make_raw_event(
    principal_id: str,
    event: EventCore[_AnyDict, EventType],
    retry_config: OneTimeRetryConfig | None,
):
    raw_event: RawEvent = {
        "principal_id": principal_id,
        "event_type": event["event_type"],
        "payload": event["payload"],
        "uuid": make_short_uuid(),
        "retry_data": (
            {
                "current_retries": 0,
                "max_retries": retry_config["max_retries"],
                # "delay_in_seconds": retry_config.get("delay_in_seconds"),
            }
            if retry_config is not None
            else None
        ),
    }
    return raw_event


class EventError(Exception):
    pass


class EventAlreadyEnqueuedError(EventError):
    pass


class EventNotFoundError(EventError):
    pass


def is_recurring_scheduled_event(event: RawEvents) -> RawRecurringScheduledEvent | None:
    if "sort_key" in event and "recurring" in event:
        return event
    return None


def is_scheduled_event(event: RawEvents) -> RawScheduledEvent | None:
    if "sort_key" in event:
        return event
    return None


def is_one_time_event(event: RawEvents) -> RawEvent | None:
    if "sort_key" not in event:
        return event
    return None


def get_exponential_backoff_interval(
    attempt: int,
    *,
    min_delay: int,
    max_delay: int | None = None,
    randomization_factor: float = 0.5,
):
    delay: float = min_delay * (2**attempt)

    random_multiplier = 1 + random.uniform(  # noqa: S311
        -randomization_factor, randomization_factor
    )
    delay *= random_multiplier

    delay = max(delay, min_delay)

    if max_delay is not None:
        delay = min(delay, max_delay)

    return delay
