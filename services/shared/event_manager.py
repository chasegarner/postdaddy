from datetime import datetime, timedelta
from typing import Any, Optional, Union
from typing_extensions import TypedDict
import uuid

import shortuuid  # type: ignore

from shared.dynamo import DynamoAdapter
from shared.events.model import (
    AllEventTypes,
    EventCore,
    RawEvent,
    RawScheduledEvent,
    SystemEventCore,
)
from shared.sqs import SqsAdapter
from shared.util import get_iso_time_string, now


_AnyDict = Union[dict[str, Any], TypedDict]


_SYSTEM_PRINCIPAL_ID = "system"


class EventManager:
    def __init__(self, queue_adapter: SqsAdapter, table_adapter: DynamoAdapter):
        self._queue_adapter = queue_adapter
        self._table_adapter = table_adapter

    def run_event(self, principal_id: str, event: EventCore[_AnyDict, AllEventTypes]):
        self._run_event(principal_id, event)

    def run_system_event(self, event: SystemEventCore[_AnyDict, AllEventTypes]):
        self._run_event(_SYSTEM_PRINCIPAL_ID, event)

    def _run_event(
        self,
        principal_id: str,
        event: Union[
            EventCore[_AnyDict, AllEventTypes], SystemEventCore[_AnyDict, AllEventTypes]
        ],
    ):
        raw_event: RawEvent = {
            "principal_id": principal_id,
            "event_type": event["event_type"],
            "payload": event["payload"],
            "uuid": _make_short_uuid(),
        }
        self._queue_adapter.enqueue(raw_event)

    def schedule_event(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, AllEventTypes],
        first_fire_date: datetime,
    ):
        # TODO: Add retry related options
        return self._schedule_event(
            principal_id=principal_id,
            event=event,
            first_fire_date=first_fire_date,
        )

    def schedule_system_event(
        self,
        sort_identifier: str,
        event: SystemEventCore[_AnyDict, AllEventTypes],
        first_fire_date: datetime,
    ):
        # Scheduled system events use a constant sort key so that events aren't duplicated (as long as they have the
        # same event_type and sort_identifier). A good example use case for this is in the indexing service. It becomes
        # impossible to have 2 scheduled events indexing the exact same subreddit. The side effect of the constant sort
        # key is that previous system event records aren't retained in the table.
        sort_key = f"{event['event_type']}_{sort_identifier}"
        return self._schedule_event(
            principal_id=_SYSTEM_PRINCIPAL_ID,
            sort_key=sort_key,
            event=event,
            first_fire_date=first_fire_date,
        )

    def _schedule_event(
        self,
        *,
        principal_id: str,
        event: Union[
            EventCore[_AnyDict, AllEventTypes], SystemEventCore[_AnyDict, AllEventTypes]
        ],
        first_fire_date: datetime,
        sort_key: Optional[str] = None,
    ):
        # TODO: Assert cleaned_fire_date is in the future
        cleaned_fire_date = first_fire_date.replace(second=0, microsecond=0)
        iso_date = get_iso_time_string(cleaned_fire_date)
        short_uuid = _make_short_uuid()
        if not sort_key:
            sort_key = f"{event['event_type']}_{iso_date}_{short_uuid}"
        raw_scheduled_event: RawScheduledEvent = {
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
        }
        self._table_adapter.write(raw_scheduled_event)

    def run_event_then_schedule(
        self,
        principal_id: str,
        event: EventCore[_AnyDict, AllEventTypes],
        offset: timedelta,
    ):
        self.run_event(principal_id, event)
        self.schedule_event(principal_id, event, now() + offset)

    def run_system_event_then_schedule(
        self,
        sort_identifier: str,
        event: SystemEventCore[_AnyDict, AllEventTypes],
        offset: timedelta,
    ):
        self.run_system_event(event)
        self.schedule_system_event(sort_identifier, event, now() + offset)


def _make_short_uuid() -> str:
    long_uuid = uuid.uuid4()
    return shortuuid.encode(long_uuid)  # type: ignore
