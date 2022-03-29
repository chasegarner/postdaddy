from typing import Any, Literal, TypedDict, TypeVar, Union

from boto3.dynamodb.types import TypeDeserializer

from shared.types import LambdaContext


DDB = Any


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
    eventName: Union[
        Literal["INSERT"],
        Literal["MODIFY"],
        Literal["REMOVE"]
    ]
    eventVersion: str
    eventSource: Literal["aws:dynamodb"]
    awsRegion: str
    dynamodb: DynamoRecordInfo
    eventSourceARN: str


def handler(event: StreamRecord, _context: LambdaContext):
    event = deserialize(event)


T = TypeVar("T")


def deserialize(data: T) -> T:
    serializer = TypeDeserializer()

    if isinstance(data, list):
        return [deserialize(v) for v in data]

    if isinstance(data, dict):
        try:
            return serializer.deserialize(data)
        except TypeError:
            return {k: deserialize(v) for k, v in data.items()}
    else:
        return data
