import json
import logging
from typing import Any, Optional, cast

import boto3
from mypy_boto3_sqs import SQSClient

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.model import DynamoStandalonePost, PostStatus, SqsStandalonePostPayload
from shared.subscription import SubscriptionManager
from shared.usage import UsageManager
from shared.util import get_datetime_from_iso_string


logger = logging.getLogger(__name__)


# TODO: This class is directly tied to the use case, and it's driving my inner perfectionist crazy, but this does the job for now.
class PostEnqueuer:
    def __init__(
        self,
        table_name: str,
        date_index_name: str,
        queue_url: str,
        usage_manager: UsageManager,
        subscription_manager: SubscriptionManager,
    ):
        self._dynamo_adapter = DynamoAdapter(table_name)
        self._date_index_name = date_index_name
        self._sqs_adapter: SQSClient = boto3.client("sqs")  # type: ignore
        self._queue_url = queue_url
        self._usage_manager = usage_manager
        self._subscription_manager = subscription_manager

    def enqueue_for_timestamp(self, iso_timestamp: str):
        # TODO: Metric the number of pages per run event
        last_key = self._enqueue_page(iso_timestamp)
        while last_key is not None:
            last_key = self._enqueue_page(iso_timestamp, last_key)

    def _enqueue_page(
        self, iso_timestamp: str, last_key: Optional[dict[str, Any]] = None
    ):

        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            last_key=last_key,
        )

        results = self._dynamo_adapter.query(query_args_builder.exact())

        for item in results.get("Items", []):
            item = cast(
                DynamoStandalonePost, item
            )  # TODO: There should be types for the dynamo row data

            entity_post_limit = self._subscription_manager.get_personal_subscription(
                item["app_team_id"]
            ).get_post_limit()

            if entity_post_limit is not None:
                date = get_datetime_from_iso_string(item["scheduled_date"])
                if (
                    self._usage_manager.get_cumulative_monthly_completed_posts(
                        item["app_team_id"], date
                    )
                    >= entity_post_limit
                ):
                    self._cancel_post(item)
                    continue

            self._enqueue_post(item)

        return results.get("LastEvaluatedKey")

    def _enqueue_post(self, item: DynamoStandalonePost):
        # TODO: This should probably use scheduler
        self._dynamo_adapter.update(
            {"name": "app_team_id", "value": item["app_team_id"]},
            {
                "name": "sort_key",
                "value": item["sort_key"],
            },
            {"status": PostStatus.PENDING},
        )
        self._enqueue_item(item)

    def _cancel_post(self, item: DynamoStandalonePost):
        self._dynamo_adapter.update(
            {"name": "app_team_id", "value": item["app_team_id"]},
            {
                "name": "sort_key",
                "value": item["sort_key"],
            },
            {"status": "CANCELED"},
        )

    def _enqueue_item(self, post_item: DynamoStandalonePost):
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


def _encode_v0_message(
    dynamo_formatted_post: DynamoStandalonePost,
) -> SqsStandalonePostPayload:
    return {
        "app_team_id": dynamo_formatted_post["app_team_id"],
        "id": dynamo_formatted_post["id"],
        "sort_key": dynamo_formatted_post["sort_key"],
        "account": dynamo_formatted_post["account"],
        "contents": dynamo_formatted_post["contents"],
    }
