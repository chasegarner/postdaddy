import json
from typing import Any, Generator, Optional, TypeVar, Union
from typing_extensions import TypedDict

import boto3
from mypy_boto3_sqs import SQSClient

from shared.util import default_type_error_handler


class SqsAdapter:
    def __init__(
        self,
        queue_url: str,
    ):
        self._sqs: SQSClient = boto3.client("sqs")  # type: ignore
        self._queue_url = queue_url

    def enqueue(
        self,
        payload: Union[TypedDict, dict[str, Any]],
        delay_in_minutes: int = 0,
        deduplication_id: Optional[str] = None,
    ):
        if deduplication_id:
            args = {
                "MessageDeduplicationId": deduplication_id,
                "MessageGroupId": "default",
            }
        else:
            args = {}
        self._sqs.send_message(
            **args,
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(payload, default=default_type_error_handler),
            DelaySeconds=(delay_in_minutes * 60),
            # MessageAttributes={
            #     "Version": {"StringValue": "0", "DataType": "String"},
            #     "Principal": {
            #         "StringValue": payload["principal_id"],
            #         "DataType": "String",
            #     },
            # },
        )

    def batch_enqueue(
        self,
        payloads: list[Union[TypedDict, dict[str, Any]]],
        delay_in_minutes: int = 0,
    ):
        for chunk in chunks(payloads, 10):
            self._sqs.send_message_batch(
                QueueUrl=self._queue_url,
                Entries=[
                    {
                        "Id": f"{index}",
                        "MessageBody": json.dumps(
                            item, default=default_type_error_handler
                        ),
                        "DelaySeconds": delay_in_minutes * 60,
                    }
                    for index, item in enumerate(chunk)
                ],
            )


T = TypeVar("T")


def chunks(items: list[T], size: int) -> Generator[list[T], None, None]:
    """Yield successive n-sized chunks from lst."""
    for i in range(0, len(items), size):
        yield items[i : i + size]
