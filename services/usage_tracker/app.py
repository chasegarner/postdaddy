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
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.events.model import EventType
from shared.importer import ImportSessionRecord
from shared.post_model import LifecycleStatus
from shared.reddit.authorization import RawRedditAccountInfoRow
from shared.subscription import RawSubscriptionRow
from shared.thirdparty.redgifs.authorizer import RawRedgifsUserInfoRecord
from shared.usage import UsageManager

# TODO: Subscription watcher should be both an audit log of subscription changes and a team user tracker.

if TYPE_CHECKING:
    from shared.events.computed_usage import UpdateEntityStartDateEvent

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)

_POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")
_USAGE_TABLE_NAME: Final = require("USAGE_TABLE_NAME")
_REDDIT_POST_IMPORT_TABLE_NAME: Final = require("REDDIT_POST_IMPORT_TABLE_NAME")
_EVENTS_QUEUE_URL: Final = require("EVENTS_QUEUE_URL")
_EVENTS_TABLE_NAME: Final = require("EVENTS_TABLE_NAME")

_usage_manager: Final = UsageManager(DynamoAdapter(_USAGE_TABLE_NAME))
_event_manager: Final = EventManager(
    SqsAdapter(_EVENTS_QUEUE_URL),
    DynamoAdapter(_EVENTS_TABLE_NAME),
)


class PostHandler(TableEventHandler):
    def __init__(self, usage_manager: UsageManager):
        self._usage_manager = usage_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))

        if new_item.get("type") != "standalone":
            error_message = (
                f"Unsupported event hit the stream handler; inserted item: {new_item}"
            )
            raise PreconditionError(error_message)

        self._usage_manager.add_scheduled_post(
            new_item["entity_id"], new_item["scheduled_date"]
        )

    def handle_modify(self, record: DynamoRecordInfo):
        updated_item = self._cast(get_new_image(record))
        previous_item = self._cast(get_old_image(record))

        if (
            updated_item.get("type") != "standalone"
            and previous_item.get("type") != "standalone"
        ):
            error_message = f"Unsupported event hit the stream handler; updated item: {updated_item}; previous item {previous_item}"
            raise PreconditionError(error_message)

        if (
            previous_item["lifecycle"] != LifecycleStatus.COMPLETED
            and updated_item["lifecycle"] == LifecycleStatus.SCHEDULED
        ):
            self._usage_manager.update_scheduled_post(
                updated_item["entity_id"],
                previous_item["scheduled_date"],
                updated_item["scheduled_date"],
            )
        elif (
            previous_item["lifecycle"] != LifecycleStatus.COMPLETED
            and updated_item["lifecycle"] == LifecycleStatus.COMPLETED
        ):
            self._usage_manager.record_post(
                updated_item["entity_id"], updated_item["scheduled_date"]
            )

    def handle_remove(self, record: DynamoRecordInfo):
        removed_item = self._cast(get_old_image(record))

        if removed_item.get("type") != "standalone":
            error_message = f"Unsupported event hit the stream handler; removed item: {removed_item}"
            raise PreconditionError(error_message)

        self._usage_manager.delete_scheduled_post(
            removed_item["entity_id"], removed_item["scheduled_date"]
        )

    def _cast(self, item: dict[str, Any]):
        return cast(AllPostsType, item)


class SocialAccountHandler(TableEventHandler):
    def __init__(self, usage_manager: UsageManager):
        self._usage_manager = usage_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        if not new_item["sk"].startswith("account_"):
            error_message = (
                f"Unsupported event hit the stream handler; inserted item: {new_item}"
            )
            raise PreconditionError(error_message)
        self._usage_manager.add_social_account(
            new_item["id"], new_item["service"], new_item["username"]
        )

    def handle_modify(self, record: DynamoRecordInfo):
        error_message = "Modify events are unsupported for this table"
        raise PreconditionError(error_message)

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        if not old_item["sk"].startswith("account_"):
            error_message = (
                f"Unsupported event hit the stream handler; removed item: {old_item}"
            )
            raise PreconditionError(error_message)
        self._usage_manager.delete_social_account(
            old_item["id"], old_item["service"], old_item["username"]
        )

    def _cast(self, record: dict[str, Any]):
        return cast(RawRedditAccountInfoRow | RawRedgifsUserInfoRecord, record)


class SubscriptionHandler(TableEventHandler):
    def __init__(self, usage_manager: UsageManager, event_manager: EventManager):
        self._usage_manager = usage_manager
        self._event_manager = event_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        logger.info("New subscription found for %s", new_item["id"])
        self._usage_manager.update_entity_start_date(
            new_item["id"], new_item["start_date"]
        )
        event: UpdateEntityStartDateEvent = {
            "event_type": EventType.UPDATE_ENTITY_START_DATE,
            "payload": {"entity_id": new_item["id"], "date": new_item["start_date"]},
        }
        self._event_manager.run_event(
            new_item["id"], event, retry_config={"max_retries": 3}
        )

    def handle_modify(self, record: DynamoRecordInfo):
        error_message = "Modify events are unsupported for this table"
        raise PreconditionError(error_message)

    def handle_remove(self, record: DynamoRecordInfo):
        error_message = "Remove events are unsupported for this table"
        raise PreconditionError(error_message)

    def _cast(self, record: dict[str, Any]):
        return cast(RawSubscriptionRow, record)


class FileQuotaHandler(TableEventHandler):
    def __init__(self, usage_manager: UsageManager):
        self._usage_manager = usage_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        if "filename" not in new_item:
            error_message = f"Unsupported event hit the file stream handler; inserted item: {new_item}"
            raise PreconditionError(error_message)
        self._usage_manager.add_file(new_item["pid"], new_item["size"])

    def handle_modify(self, record: DynamoRecordInfo):
        error_message = "Modify events are unsupported for this table"
        raise PreconditionError(error_message)

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        if "filename" not in old_item:
            error_message = f"Unsupported event hit the file stream handler; removed item: {old_item}"
            raise PreconditionError(error_message)
        self._usage_manager.delete_file(old_item["pid"], old_item["size"])

    def _cast(self, record: dict[str, Any]):
        return cast(RawFileRecord, record)


class ImportSessionHandler(TableEventHandler):
    def __init__(self, usage_manager: UsageManager):
        self._usage_manager = usage_manager

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(get_new_image(record))
        self._usage_manager.add_import_session(new_item["principal_id"])

    def handle_modify(self, record: DynamoRecordInfo):
        error_message = "Modify events are unsupported for this table"
        raise PreconditionError(error_message)

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(get_old_image(record))
        if "filename" not in old_item:
            error_message = f"Unsupported event hit the file stream handler; removed item: {old_item}"
            raise PreconditionError(error_message)
        self._usage_manager.delete_import_session(old_item["principal_id"])

    def _cast(self, record: dict[str, Any]):
        return cast(ImportSessionRecord, record)


def handler(event: AttributeValueTypeDef, _context: LambdaContext):
    return _stream_hander.process_records(event)


_TABLE_NAMES_TO_HANDLERS: dict[str, TableEventHandler] = {
    _SOCIAL_ACCOUNTS_TABLE_NAME: SocialAccountHandler(_usage_manager),
    _POST_TABLE_NAME: PostHandler(_usage_manager),
    _SUBSCRIPTION_TABLE_NAME: SubscriptionHandler(_usage_manager, _event_manager),
    _CONTENT_FILESYSTEM_TABLE_NAME: FileQuotaHandler(_usage_manager),
    _REDDIT_POST_IMPORT_TABLE_NAME: ImportSessionHandler(_usage_manager),
}

_stream_hander: Final = DynamoStreamHandler(_TABLE_NAMES_TO_HANDLERS)
