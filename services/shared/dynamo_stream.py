import abc
from collections.abc import Mapping, Sequence
import logging
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, TypeVar, cast

from boto3.dynamodb.types import TypeDeserializer

logger: Final = logging.getLogger(__name__)


# Whitelisted because it needs to match internal type stubs
class AttributeValueTypeDef(TypedDict, total=False):
    S: str
    N: str
    B: bytes
    SS: Sequence[str]
    NS: Sequence[str]
    BS: Sequence[bytes]
    M: Mapping[str, Any]
    L: Sequence[Any]
    NULL: bool
    BOOL: bool


class DynamoRecordInfo(TypedDict):
    ApproximateCreationDateTime: ReadOnly[int]
    SequenceNumber: ReadOnly[str]
    SizeBytes: ReadOnly[int]
    StreamViewType: ReadOnly[
        Literal["KEYS_ONLY", "NEW_IMAGE", "OLD_IMAGE", "NEW_AND_OLD_IMAGES"]
    ]
    Keys: ReadOnly[NotRequired[dict[str, Any]]]
    NewImage: ReadOnly[NotRequired[dict[str, Any]]]
    OldImage: ReadOnly[NotRequired[dict[str, Any]]]


class StreamRecord(TypedDict):
    eventID: ReadOnly[str]
    eventName: ReadOnly[Literal["INSERT", "MODIFY", "REMOVE"]]
    eventVersion: ReadOnly[str]
    eventSource: ReadOnly[Literal["aws:dynamodb"]]
    awsRegion: ReadOnly[str]
    dynamodb: ReadOnly[DynamoRecordInfo]
    eventSourceARN: ReadOnly[str]


class StreamEvent(TypedDict):
    Records: ReadOnly[list[StreamRecord]]


class TableEventHandler(metaclass=abc.ABCMeta):
    @abc.abstractmethod
    def handle_insert(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_modify(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def handle_remove(self, record: DynamoRecordInfo) -> None:
        raise NotImplementedError


class DynamoStreamHandler:
    def __init__(self, handlers_per_table: dict[str, TableEventHandler]):
        self._handlers = handlers_per_table

    def process_records(self, stream_event: AttributeValueTypeDef):
        events = deserialize(stream_event, StreamEvent)

        failures: list[str] = []

        for event in events["Records"]:
            table_name = _get_table_name_from_arn(event["eventSourceARN"])

            try:
                handler = self._handlers[table_name]
            except KeyError:
                # Instead of a default handler, just chalk it up as an error
                failures.append(event["dynamodb"]["SequenceNumber"])
                continue

            event_type = event["eventName"]

            if event_type == "INSERT":
                handler_method = handler.handle_insert
            elif event_type == "MODIFY":
                handler_method = handler.handle_modify
            elif event_type == "REMOVE":
                handler_method = handler.handle_remove
            else:
                error_message = f'Unrecognized event name "{event_type}"'
                raise AssertionError(error_message)

            try:
                handler_method(event["dynamodb"])
            except Exception:
                logger.exception("Failed to process a usage event")
                failures.append(event["dynamodb"]["SequenceNumber"])

        return _make_failure_response(failures)


def get_new_image(record: DynamoRecordInfo):
    new_image = record.get("NewImage")
    if new_image is None:
        error_message = "Record does not include the new image"
        raise RuntimeError(error_message)
    return new_image


def get_old_image(record: DynamoRecordInfo):
    old_image = record.get("OldImage")
    if old_image is None:
        error_message = "Record does not include the old image"
        raise RuntimeError(error_message)
    return old_image


def _get_table_name_from_arn(arn: str):
    arn_segments = arn.split(":", maxsplit=5)

    if len(arn_segments) != 6:
        error_message = f'ARN "{arn}" not in expected format'
        raise AssertionError(error_message)

    resource = arn_segments[-1]
    resource_segments = resource.split("/")

    if len(resource_segments) != 4 or resource_segments[0] != "table":
        error_message = f'ARN "{arn}" does not appear to reference a table stream'
        raise AssertionError(error_message)

    return resource_segments[1]


def _make_failure_response(failures: list[str]):
    return {"batchItemFailures": [{"itemIdentifier": failure} for failure in failures]}


T = TypeVar("T")


def deserialize(data: AttributeValueTypeDef, type_: type[T]) -> T:
    serializer = TypeDeserializer()
    return cast(type_, _deserialize(data, serializer))


def _deserialize(data: Any, serializer: TypeDeserializer) -> Any:
    # TODO (Immut): The types are not perfect here...
    if isinstance(data, list):
        return [_deserialize(v, serializer) for v in data]

    if isinstance(data, Mapping):
        try:
            return serializer.deserialize(cast(AttributeValueTypeDef, data))
        except TypeError:
            return {k: _deserialize(v, serializer) for k, v in data.items()}
    else:
        return data
