from collections.abc import Generator, Mapping
import json
from typing import Any, NotRequired, TypedDict, TypeVar

import boto3
from mypy_boto3_sqs import SQSClient
from mypy_boto3_sqs.type_defs import SendMessageBatchRequestEntryTypeDef

from shared.util import default_type_error_handler


class BatchQueueMessage(TypedDict):
    message: Mapping[str, Any]
    deduplication_id: NotRequired[str]
    message_group_id: NotRequired[str]


class SqsAdapter:
    def __init__(
        self,
        queue_url: str,
    ):
        self._sqs: SQSClient = boto3.client("sqs")  # type: ignore
        self._queue_url = queue_url

    def enqueue(
        self,
        payload: Mapping[str, Any],
        *,
        delay_in_seconds: int = 0,
        deduplication_id: str | None = None,
        message_group_id: str | None = None,
    ):
        if deduplication_id:
            if message_group_id is None:
                message_group_id = "default"
            args: dict[str, Any] = {
                "MessageDeduplicationId": deduplication_id,
                "MessageGroupId": message_group_id,
            }
        else:
            args = {}
        self._sqs.send_message(
            **args,
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(payload, default=default_type_error_handler),
            DelaySeconds=delay_in_seconds,
        )

    def batch_enqueue(
        self,
        payloads: list[BatchQueueMessage],
        *,
        delay_in_seconds: int = 0,
    ):
        for chunk in chunks(payloads, 10):
            self._sqs.send_message_batch(
                QueueUrl=self._queue_url,
                Entries=list(_make_batch_queue_entries(chunk, delay_in_seconds)),
            )


def _make_batch_queue_entries(chunk: list[BatchQueueMessage], delay_in_seconds: int):
    for index, item in enumerate(chunk):
        queue_item: SendMessageBatchRequestEntryTypeDef = {
            "Id": f"{index}",
            "MessageBody": json.dumps(
                item["message"], default=default_type_error_handler
            ),
            "DelaySeconds": delay_in_seconds,
        }
        if (deduplication_id := item.get("deduplication_id")) is not None:
            queue_item["MessageDeduplicationId"] = deduplication_id
            queue_item["MessageGroupId"] = item.get("message_group_id", "default")
        yield queue_item


T = TypeVar("T")


def chunks(items: list[T], size: int) -> Generator[list[T], None, None]:
    """Yield successive n-sized chunks from lst."""
    for i in range(0, len(items), size):
        yield items[i : i + size]
