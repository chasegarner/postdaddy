from datetime import timedelta
from decimal import Decimal
from typing import Literal, TypedDict

from shared.dynamo import ConditionError, DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_epoch_with_offset, get_iso_time_string, now

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
DELETE_ALL_SCHEDULED_POSTS_OPERATION_NAME = "delete-all-scheduled-posts"


class _LockRecordContents(TypedDict):
    timestamp: str
    ttl: int | Decimal


class DeleteAllScheduledPostsMessage(TypedDict):
    event: Literal["delete-all-scheduled-posts"]
    entity_id: str
    context_id: str
    created_before: str


class ContentDeleter:
    def __init__(
        self, lock_table_adapter: DynamoAdapter, cleanup_queue_adapter: SqsAdapter
    ):
        self._lock_table_adapter = lock_table_adapter
        self._cleanup_queue_adapter = cleanup_queue_adapter

    def schedule_delete_all_scheduled_posts_event(
        self, entity_id: str, context_id: str
    ):
        lock_date = now()
        lock_date_iso = get_iso_time_string(lock_date)

        contents: _LockRecordContents = {
            "timestamp": lock_date_iso,
            "ttl": get_epoch_with_offset(
                timedelta(minutes=30), reference_date=lock_date
            ),
        }
        try:
            self._lock_table_adapter.write_strict(
                {"name": _PARTITION_KEY_NAME, "value": entity_id},
                {
                    "name": _SORT_KEY_NAME,
                    "value": DELETE_ALL_SCHEDULED_POSTS_OPERATION_NAME,
                },
                contents,
                raise_error=True,
            )
        except ConditionError:
            raise EventAlreadyRunningError

        message: DeleteAllScheduledPostsMessage = {
            "event": DELETE_ALL_SCHEDULED_POSTS_OPERATION_NAME,
            "entity_id": entity_id,
            "context_id": context_id,
            "created_before": lock_date_iso,
        }
        self._cleanup_queue_adapter.enqueue(
            message,
            # SQS FIFO queues have a deduplication window of 5 minutes, and there's no way to change it.
            # I'm using a trick to get a 10 second deduplication window, although it reintroduces
            # a race condition. If the first request is processed at the end of the 10 second
            # boundary and another is processed at the beginning of the next window, this could still
            # run twice.
            deduplication_id=f"{DELETE_ALL_SCHEDULED_POSTS_OPERATION_NAME}_{int(lock_date.timestamp()) // 10}",
            message_group_id=f"{entity_id}_{context_id}",
        )

    def complete_delete_all_scheduled_posts_event(
        self, entity_id: str, context_id: str
    ):
        # Delete the lock
        self._lock_table_adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {
                "name": _SORT_KEY_NAME,
                "value": DELETE_ALL_SCHEDULED_POSTS_OPERATION_NAME,
            },
        )

    def schedule_delete_all_content_event(self, entity_id: str, context_id: str):
        pass


class ContentDeleterError(Exception):
    pass


class EventAlreadyRunningError(ContentDeleterError):
    pass
