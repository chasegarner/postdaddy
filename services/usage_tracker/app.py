import abc
import logging
from typing import Any, Literal, TypedDict, TypeVar, Union

from boto3.dynamodb.types import TypeDeserializer

from shared.types import LambdaContext
from shared.util import require


logger = logging.getLogger(__name__)

POST_TABLE_NAME = require("POST_TABLE_NAME")
ACCOUNTS_TABLE_NAME = require("ACCOUNTS_TABLE_NAME")
SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")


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
    def __init__(self):
        pass

    @abc.abstractmethod
    def handle_insert(self, record: StreamRecord) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_modify(self, record: StreamRecord) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_remove(self, record: StreamRecord) -> None:
        raise NotImplementedError


class PostHandler(Handler):
    def handle_insert(self, record: StreamRecord):
        pass

    def handle_modify(self, record: StreamRecord):
        pass

    def handle_remove(self, record: StreamRecord):
        pass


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
                handler.handle_insert(event)
            elif event_type == "MODIFY":
                handler.handle_modify(event)
            elif event_type == "REMOVE":
                handler.handle_remove(event)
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

    if isinstance(data, dict):
        try:
            return serializer.deserialize(data)  # type: ignore
        except TypeError:
            return {k: deserialize(v) for k, v in data.items()}  # type: ignore
    else:
        return data


TABLE_NAMES_TO_HANDLERS: dict[str, Handler] = {POST_TABLE_NAME: PostHandler()}
