import json
from typing import Any, Union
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
        self, payload: Union[TypedDict, dict[str, Any]], delay_in_minutes: int = 0
    ):
        self._sqs.send_message(
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(payload, default=default_type_error_handler),
            DelaySeconds=(delay_in_minutes * 60)
            # MessageAttributes={
            #     "Version": {"StringValue": "0", "DataType": "String"},
            #     "Principal": {
            #         "StringValue": payload["principal_id"],
            #         "DataType": "String",
            #     },
            # },
        )
