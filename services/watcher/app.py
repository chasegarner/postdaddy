import logging
from typing import TYPE_CHECKING, Any, Final, cast

from shared.all_posts import AllPostsType
from shared.aws.dynamo import DynamoAdapter
from shared.aws.dynamo_stream import (
    AttributeValueTypeDef,
    DynamoRecordInfo,
    DynamoStreamHandler,
    TableEventHandler,
    get_new_image,
    get_old_image,
)
from shared.aws.lambda_types import LambdaContext
from shared.aws.sqs import SqsAdapter
from shared.content.filesystem import RawFileRecord
from shared.environment import get_application_stage_name, require
from shared.event_manager import EventManager
from shared.events.content import (
    CreateFileEvent,
    DeleteFileEvent,
    FileRecordData,
    UpdateFileEvent,
)
from shared.events.model import EventType
from shared.reddit.post_model import RedditPost  # TODO

if TYPE_CHECKING:
    from shared.events.reddit import (
        RedditPostCreatedEvent,
        RedditPostDeletedEvent,
        RedditPostUpdatedEvent,
    )

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)

_POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")

_sqs_adapter: Final = SqsAdapter(_EVENT_QUEUE_URL)
_event_manager: Final = EventManager(_sqs_adapter, DynamoAdapter(_EVENT_TABLE_NAME))


class PostHandler(TableEventHandler):
    def __init__(self, event_manager: EventManager):
        self._event_manager = event_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        principal_id = f"{new_item['entity_id']}_{new_item['context_id']}"
        # TODO
        if new_item["service"] == "reddit":
            payload: RedditPostCreatedEvent = {
                "event_type": EventType.REDDIT_POST_CREATED,
                "payload": {
                    "new_info": {
                        "scheduled_date": new_item["scheduled_date"],
                        "subreddit": new_item["content"]["subreddit"],
                        "account": new_item["content"]["account"],
                        "post_id": new_item["id"],
                        "file_id": _get_file_id(new_item),
                        "lifecycle": new_item["lifecycle"],
                    }
                },
            }
            self._event_manager.run_event(
                principal_id, payload, retry_config={"max_retries": 3}
            )

    def handle_modify(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        old_item = self._cast(get_old_image(record))
        principal_id = f"{new_item['entity_id']}_{new_item['context_id']}"
        # TODO
        if new_item["service"] == "reddit" and old_item["service"] == "reddit":
            payload: RedditPostUpdatedEvent = {
                "event_type": EventType.REDDIT_POST_UPDATED,
                "payload": {
                    "new_info": {
                        "scheduled_date": new_item["scheduled_date"],
                        "subreddit": new_item["content"]["subreddit"],
                        "account": new_item["content"]["account"],
                        "post_id": new_item["id"],
                        "file_id": _get_file_id(new_item),
                        "lifecycle": new_item["lifecycle"],
                    },
                    "old_info": {
                        "scheduled_date": old_item["scheduled_date"],
                        "subreddit": old_item["content"]["subreddit"],
                        "account": old_item["content"]["account"],
                        "post_id": old_item["id"],
                        "file_id": _get_file_id(old_item),
                        "lifecycle": old_item["lifecycle"],
                    },
                },
            }
            self._event_manager.run_event(
                principal_id, payload, retry_config={"max_retries": 3}
            )

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        principal_id = f"{old_item['entity_id']}_{old_item['context_id']}"
        # TODO
        if old_item["service"] == "reddit":
            payload: RedditPostDeletedEvent = {
                "event_type": EventType.REDDIT_POST_DELETED,
                "payload": {
                    "old_info": {
                        "scheduled_date": old_item["scheduled_date"],
                        "subreddit": old_item["content"]["subreddit"],
                        "account": old_item["content"]["account"],
                        "post_id": old_item["id"],
                        "file_id": _get_file_id(old_item),
                        "lifecycle": old_item["lifecycle"],
                    }
                },
            }
            self._event_manager.run_event(
                principal_id, payload, retry_config={"max_retries": 3}
            )

    def _cast(self, item: dict[str, Any]):
        return cast(AllPostsType, item)


def _get_file_id(post: RedditPost):
    media_info = post["content"]["body"].get("info")
    if media_info:
        return media_info["file_id"]
    return None


class FileHandler(TableEventHandler):
    def __init__(self, event_manager: EventManager):
        self._event_manager = event_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        payload: CreateFileEvent = {
            "event_type": EventType.CREATE_FILE,
            "payload": {"created_file": _make_abbreviated_file_record(new_item)},
        }
        self._event_manager.run_event(
            new_item["pid"], payload, retry_config={"max_retries": 3}
        )

    def handle_modify(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        new_item = self._cast(get_new_image(record))
        payload: UpdateFileEvent = {
            "event_type": EventType.UPDATE_FILE,
            "payload": {
                "previous_version": _make_abbreviated_file_record(old_item),
                "current_version": _make_abbreviated_file_record(new_item),
            },
        }
        self._event_manager.run_event(
            new_item["pid"], payload, retry_config={"max_retries": 3}
        )

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        payload: DeleteFileEvent = {
            "event_type": EventType.DELETE_FILE,
            "payload": {"deleted_file": _make_abbreviated_file_record(old_item)},
        }
        self._event_manager.run_event(
            old_item["pid"], payload, retry_config={"max_retries": 3}
        )

    def _cast(self, item: dict[str, Any]):
        return cast(RawFileRecord, item)


def _make_abbreviated_file_record(original_record: RawFileRecord) -> FileRecordData:
    if tags := original_record.get("tags"):
        tags = list(tags)
    else:
        tags = []
    return {
        "pid": original_record["pid"],
        "sk": original_record["sk"],
        "filename": original_record["filename"],
        "tags": tags,
    }


def handler(event: AttributeValueTypeDef, _context: LambdaContext):
    return _stream_hander.process_records(event)


_TABLE_NAMES_TO_HANDLERS: Final[dict[str, TableEventHandler]] = {
    _POST_TABLE_NAME: PostHandler(_event_manager),
    _CONTENT_FILESYSTEM_TABLE_NAME: FileHandler(_event_manager),
}

_stream_hander: Final = DynamoStreamHandler(_TABLE_NAMES_TO_HANDLERS)
