from datetime import timedelta
from decimal import Decimal
from typing import Final, Literal, ReadOnly, TypedDict, cast

from shared.aws.dynamo import ConditionError, DynamoAdapter, DynamoKey
from shared.aws.sqs import SqsAdapter
from shared.date import get_epoch_with_offset, get_iso_time_string, now

_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME: Final = (
    "delete-all-scheduled-reddit-posts"
)


class _LockRecordContents(TypedDict):
    timestamp: ReadOnly[str]
    ttl: ReadOnly[int | Decimal]


class _LockRecord(_LockRecordContents):
    id: ReadOnly[str]
    sk: ReadOnly[str]


class DeleteAllScheduledPostsMessage(TypedDict):
    event: ReadOnly[Literal["delete-all-scheduled-reddit-posts"]]
    entity_id: ReadOnly[str]
    context_id: ReadOnly[str]
    created_before: ReadOnly[str]


# TODO: Delete this when there's a valid message type where there's no context ID
class _DummyMessage(TypedDict):
    event: ReadOnly[Literal["dummy"]]
    entity_id: ReadOnly[str]


_MessageTypes = DeleteAllScheduledPostsMessage | _DummyMessage


class ContentDeleter:
    def __init__(
        self, lock_table_adapter: DynamoAdapter, cleanup_queue_adapter: SqsAdapter
    ):
        self._lock_table_adapter = lock_table_adapter
        self._cleanup_queue_adapter = cleanup_queue_adapter

    def schedule_delete_all_scheduled_reddit_posts_event(
        self, entity_id: str, context_id: str
    ):
        lock_date_iso = self._write_lock_record(entity_id, context_id)

        message: DeleteAllScheduledPostsMessage = {
            "event": DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME,
            "entity_id": entity_id,
            "context_id": context_id,
            "created_before": lock_date_iso,
        }
        self._cleanup_queue_adapter.enqueue(message)

    def _write_lock_record(self, entity_id: str, context_id: str):
        lock_date = now()
        lock_date_iso = get_iso_time_string(lock_date)

        contents: _LockRecordContents = {
            "timestamp": lock_date_iso,
            "ttl": get_epoch_with_offset(
                # The delta is 60 minutes since that's 3x (max receive count) the visbility timeout
                timedelta(minutes=60),
                reference_date=lock_date,
            ),
        }
        try:
            self._lock_table_adapter.write_strict(
                _make_entity_and_context_pkey(entity_id, context_id),
                _make_operation_skey(DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME),
                contents,
                raise_error=True,
            )
        except ConditionError:
            raise EventAlreadyRunningError

        return lock_date_iso

    def complete_delete_all_scheduled_reddit_posts_event(
        self, entity_id: str, context_id: str
    ):
        self._lock_table_adapter.delete(
            _make_entity_and_context_pkey(entity_id, context_id),
            _make_operation_skey(DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME),
        )

    def check_if_complete_delete_all_scheduled_reddit_posts_event_is_completed(
        self, entity_id: str, context_id: str
    ):
        record = self._get_lock_record(
            entity_id, context_id, DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME
        )
        return record is None

    def _get_lock_record(
        self, entity_id: str, context_id: str | None, operation_name: str
    ):
        lock_record = self._lock_table_adapter.read(
            _make_entity_and_context_pkey(entity_id, context_id),
            _make_operation_skey(operation_name),
        )
        return cast(_LockRecord | None, lock_record)

    def schedule_delete_all_content_event(self, entity_id: str, context_id: str):
        pass


def _make_entity_and_context_pkey(entity_id: str, context_id: str | None) -> DynamoKey:
    context_id_section = "" if context_id is None else f"_{context_id}"
    return {"name": _PARTITION_KEY_NAME, "value": f"{entity_id}{context_id_section}"}


def _make_operation_skey(operation_name: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": operation_name}


class ContentDeleterError(Exception):
    pass


class EventAlreadyRunningError(ContentDeleterError):
    pass
