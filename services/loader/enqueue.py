import json
from typing import Any, Optional, cast

import boto3
from mypy_boto3_sqs import SQSClient

from shared.dynamo import DynamoAdapter


# TODO: This class is directly tied to the use case, and it's driving my inner perfectionist crazy, but this does the job for now.
class PostEnqueuer:
    def __init__(self, table_name: str, date_index_name: str, queue_url: str):
        self._dynamo_adapter = DynamoAdapter(table_name)
        self._date_index_name = date_index_name
        self._sqs_adapter: SQSClient = boto3.client("sqs")  # type: ignore
        self._queue_url = queue_url

    def enqueue_for_timestamp(self, iso_timestamp: str):
        last_key = self._enqueue_page(iso_timestamp)
        while last_key is not None:
            last_key = self._enqueue_page(iso_timestamp, last_key)

    def _enqueue_page(
        self, iso_timestamp: str, last_key: Optional[dict[str, Any]] = None
    ):
        kwargs = {"last_key": last_key} if last_key else {}
        results = self._dynamo_adapter.query(
            {"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            **kwargs
        )

        for item in results.get("Items", []):
            item = cast(Any, item)  # There should be types for the dynamo row data
            self._dynamo_adapter.update(
                {"name": "app_team_id", "value": item["app_team_id"]},
                {
                    "name": "composite_key",
                    "value": item["composite_key"],
                },
                {"status": "PENDING"},
            )
            self._enqueue_item(item)

        return results.get("LastEvaluatedKey")

    def _enqueue_item(self, post_item: Any):
        message = _encode_v0_message(post_item)
        self._sqs_adapter.send_message(
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(message),
            MessageAttributes={
                "Version": {"StringValue": "0", "DataType": "String"},
                "RequestedBy": {
                    "StringValue": post_item["app_team_id"],
                    "DataType": "String",
                },
            },
        )


def _encode_v0_message(dynamo_formatted_post: dict[str, Any]) -> dict[str, Any]:
    return {**dynamo_formatted_post["contents"]}
