from collections.abc import Generator, Mapping
import json
from typing import TYPE_CHECKING, Any, NotRequired, ReadOnly, TypedDict, TypeVar

import boto3

from shared.aws.lambda_types import SqsMessage, SqsMessageAttribute
from shared.util import default_type_error_handler

if TYPE_CHECKING:
    from mypy_boto3_sqs import SQSClient
    from mypy_boto3_sqs.type_defs import (
        MessageAttributeValueTypeDef,
        SendMessageBatchRequestEntryTypeDef,
    )


class BatchQueueMessage(TypedDict):
    message: ReadOnly[Mapping[str, Any]]
    deduplication_id: ReadOnly[NotRequired[str]]
    message_group_id: ReadOnly[NotRequired[str]]


class SqsAdapter:
    def __init__(
        self,
        queue_url: str,
    ):
        self._sqs: SQSClient = boto3.client("sqs")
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

    def forward_message(
        self,
        message: SqsMessage,
        *,
        # "Any" is actually MessageAttributeValueTypeDef
        additional_attributes: dict[str, Any] | None = None,
    ):
        # TODO: This doesn't support FIFO queue parameters
        original_attributes = _convert_message_attributes_to_input_format(message)
        all_attributes = (
            original_attributes
            if additional_attributes is None
            else {**original_attributes, **additional_attributes}
        )
        self._sqs.send_message(
            QueueUrl=self._queue_url,
            MessageBody=message["body"],
            MessageAttributes=all_attributes,
        )


def _convert_message_attributes_to_input_format(
    message: SqsMessage,
):
    return {
        attribute_name: _convert_attribute(attribute_data)
        for attribute_name, attribute_data in message["messageAttributes"].items()
    }


def _convert_attribute(attribute: SqsMessageAttribute):
    new_attribute: MessageAttributeValueTypeDef = {"DataType": attribute["dataType"]}
    if (string_value := attribute.get("stringValue")) is not None:
        new_attribute["StringValue"] = string_value
    if (binary_value := attribute.get("binaryValue")) is not None:
        new_attribute["BinaryValue"] = binary_value
    # SMH...
    # https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_MessageAttributeValue.html#SQS-Type-MessageAttributeValue-StringListValues
    # if (string_list_values := attribute.get("stringListValues")) is not None:
    #     new_attribute["StringListValues"] = string_list_values
    # if (binary_list_values := attribute.get("binaryListValues")) is not None:
    #     new_attribute["BinaryListValues"] = binary_list_values
    return new_attribute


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


def chunks(items: list[T], size: int) -> Generator[list[T]]:
    """Yield successive n-sized chunks from lst."""
    for i in range(0, len(items), size):
        yield items[i : i + size]
