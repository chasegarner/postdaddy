import abc
import logging
from typing import Any, Literal, Mapping, TypedDict, TypeVar, Union, cast

from boto3.dynamodb.types import TypeDeserializer

from shared.content.filesystem import RawFileRecord
from shared.error import PreconditionError
from shared.model import DynamoStandalonePost, LifecycleStatus
from shared.reddit.authorization import AccountConnectionRecord
from shared.types import LambdaContext
from shared.usage import UsageManager
from shared.util import require


# TODO: Subscription watcher should be both an audit log of subscription changes and a team user tracker.

if require("STAGE") == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger = logging.getLogger(__name__)

POST_TABLE_NAME = require("POST_TABLE_NAME")
ACCOUNTS_TABLE_NAME = require("ACCOUNTS_TABLE_NAME")
SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")


class DynamoData(TypedDict, total=False):
    Keys: dict[str, Any]
    NewImage: dict[str, Any]
    OldImage: dict[str, Any]


class DynamoRecordInfo(DynamoData):
    ApproximateCreationDateTime: int
    SequenceNumber: str
    SizeBytes: int
    StreamViewType: Union[
        Literal["KEYS_ONLY"],
        Literal["NEW_IMAGE"],
        Literal["OLD_IMAGE"],
        Literal["NEW_AND_OLD_IMAGES"],
    ]


class StreamRecord(TypedDict):
    eventID: str
    eventName: Union[Literal["INSERT"], Literal["MODIFY"], Literal["REMOVE"]]
    eventVersion: str
    eventSource: Literal["aws:dynamodb"]
    awsRegion: str
    dynamodb: DynamoRecordInfo
    eventSourceARN: str


class Records(TypedDict):
    Records: list[StreamRecord]


class Handler(metaclass=abc.ABCMeta):
    def __init__(self, usage_table_name: str):
        self._usage_manager = UsageManager(usage_table_name)

    @abc.abstractmethod
    def handle_insert(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_modify(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_remove(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError


class PostHandler(Handler):
    # TODO: There is no type bounding in this Handler class, so any changes to the
    # base model could break this class. It should be bound to a TypedDict
    # derived from the validated object types (StandalonePost, etc).

    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(_get_new_image(record))

        if new_item.get("type") != "standalone":
            raise PreconditionError(
                f"Unsupported event hit the stream handler; inserted item: {new_item}"
            )

        self._usage_manager.add_scheduled_post(
            new_item["principal_id"], new_item["scheduled_date"]
        )

    def handle_modify(self, record: DynamoRecordInfo):
        updated_item = self._cast(_get_new_image(record))
        previous_item = self._cast(_get_old_image(record))

        if (
            updated_item.get("type") != "standalone"
            and previous_item.get("type") != "standalone"
        ):
            raise PreconditionError(
                f"Unsupported event hit the stream handler; updated item: {updated_item}; previous item {previous_item}"
            )

        if (
            previous_item["status"] != LifecycleStatus.COMPLETED
            and updated_item["status"] == LifecycleStatus.SCHEDULED
        ):
            self._usage_manager.update_scheduled_post(
                updated_item["principal_id"],
                previous_item["scheduled_date"],
                updated_item["scheduled_date"],
            )
        elif (
            previous_item["status"] != LifecycleStatus.COMPLETED
            and updated_item["status"] == LifecycleStatus.COMPLETED
        ):
            self._usage_manager.record_post(
                updated_item["principal_id"], updated_item["scheduled_date"]
            )

    def handle_remove(self, record: DynamoRecordInfo):
        removed_item = self._cast(_get_old_image(record))

        if removed_item.get("type") != "standalone":
            raise PreconditionError(
                f"Unsupported event hit the stream handler; removed item: {removed_item}"
            )

        self._usage_manager.delete_scheduled_post(
            removed_item["principal_id"], removed_item["scheduled_date"]
        )

    def _cast(self, item: dict[str, Any]):
        return cast(DynamoStandalonePost, item)


class RedditAccountHandler(Handler):
    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(_get_new_image(record))
        if not new_item["sort_key"].startswith("account_"):
            raise PreconditionError(
                f"Unsupported event hit the stream handler; inserted item: {new_item}"
            )
        self._usage_manager.add_reddit_account(new_item["principal_id"])

    def handle_modify(self, record: DynamoRecordInfo):
        raise PreconditionError("Modify events are unsupported for this table")

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(_get_old_image(record))
        if not old_item["sort_key"].startswith("account_"):
            raise PreconditionError(
                f"Unsupported event hit the stream handler; removed item: {old_item}"
            )
        self._usage_manager.delete_reddit_account(old_item["principal_id"])

    def _cast(self, record: dict[str, Any]):
        return cast(AccountConnectionRecord, record)


class SubscriptionHandler(Handler):
    def handle_insert(self, record: DynamoRecordInfo):
        return

    def handle_modify(self, record: DynamoRecordInfo):
        return

    def handle_remove(self, record: DynamoRecordInfo):
        return


class FileQuotaHandler(Handler):
    def handle_insert(self, record: DynamoRecordInfo):
        new_item = self._cast(_get_new_image(record))
        if "filename" not in new_item:
            raise PreconditionError(
                f"Unsupported event hit the file stream handler; inserted item: {new_item}"
            )
        self._usage_manager.add_file(new_item["pid"], new_item["size"])

    def handle_modify(self, record: DynamoRecordInfo):
        raise PreconditionError("Modify events are unsupported for this table")

    def handle_remove(self, record: DynamoRecordInfo):
        old_item = self._cast(_get_old_image(record))
        if "filename" not in old_item:
            raise PreconditionError(
                f"Unsupported event hit the file stream handler; removed item: {old_item}"
            )
        self._usage_manager.delete_file(old_item["pid"], old_item["size"])

    def _cast(self, record: dict[str, Any]):
        return cast(RawFileRecord, record)


def _get_new_image(record: DynamoRecordInfo):
    try:
        return record["NewImage"]
    except KeyError:
        raise RuntimeError("Record does not include the new image")


def _get_old_image(record: DynamoRecordInfo):
    try:
        return record["OldImage"]
    except KeyError:
        raise RuntimeError("Record does not include the old image")


def handler(events: Records, _context: LambdaContext):
    events = deserialize(events)

    failures: list[str] = []

    for event in events["Records"]:
        table_name = _get_table_name_from_arn(event["eventSourceARN"])

        try:
            handler = TABLE_NAMES_TO_HANDLERS[table_name]
        except KeyError:
            # Instead of a default handler, just chalk it up as an error
            failures.append(event["dynamodb"]["SequenceNumber"])
            continue

        event_type = event["eventName"]

        try:
            if event_type == "INSERT":
                handler.handle_insert(event["dynamodb"])
            elif event_type == "MODIFY":
                handler.handle_modify(event["dynamodb"])
            elif event_type == "REMOVE":
                handler.handle_remove(event["dynamodb"])
            else:
                raise AssertionError(f'Unrecognized event name "{event_type}"')
        except:
            logger.exception("Failed to process a usage event")
            failures.append(event["dynamodb"]["SequenceNumber"])

    return _make_failure_response(failures)


def _get_table_name_from_arn(arn: str):
    arn_segments = arn.split(":", maxsplit=5)

    if len(arn_segments) != 6:
        raise AssertionError(f'ARN "{arn}" not in expected format')

    resource = arn_segments[-1]
    resource_segments = resource.split("/")

    if len(resource_segments) != 4 or resource_segments[0] != "table":
        raise AssertionError(f'ARN "{arn}" does not appear to reference a table stream')

    table_name = resource_segments[1]

    return table_name


def _make_failure_response(failures: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": failure} for failure in failures]}


T = TypeVar("T")


def deserialize(data: T) -> T:
    serializer = TypeDeserializer()

    if isinstance(data, list):
        return [deserialize(v) for v in data]  # type: ignore

    if isinstance(data, Mapping):
        try:
            return serializer.deserialize(data)  # type: ignore
        except TypeError:
            return {k: deserialize(v) for k, v in data.items()}  # type: ignore
    else:
        return data


TABLE_NAMES_TO_HANDLERS: dict[str, Handler] = {
    ACCOUNTS_TABLE_NAME: RedditAccountHandler(USAGE_TABLE_NAME),
    POST_TABLE_NAME: PostHandler(USAGE_TABLE_NAME),
    SUBSCRIPTION_TABLE_NAME: SubscriptionHandler(USAGE_TABLE_NAME),
}
