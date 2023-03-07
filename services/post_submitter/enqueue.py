import json
import logging
from typing import Any, Optional, cast

import boto3
from mypy_boto3_sqs import SQSClient

from .model import ConditionalDeletePostPayload, NewPostPayload, UpdateStatsPayload
from shared.analytics import PostAnalyticsRow
from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.post_model import (
    DynamoPostDeletion,
    DynamoStandalonePost,
    PostStatus,
)
from shared.subscription import SubscriptionManager
from shared.usage import UsageManager
from shared.util import default_type_error_handler, get_datetime_from_iso_string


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
        while last_key is not None:  # type: ignore
            last_key = self._enqueue_page(iso_timestamp, last_key)

    def _enqueue_page(
        self, iso_timestamp: str, last_key: Optional[dict[str, Any]] = None
    ):

        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            last_key=last_key,
        )

        results = self._dynamo_adapter.query(query_args_builder.all())

        items = results.get("Items", [])

        logger.warning("%s item(s) found", len(items))

        for item in items:
            item = cast(dict[str, Any], item)
            if item["sort_key"].startswith("standalone_"):
                self._enqueue_scheduled_post(cast(DynamoStandalonePost, item))
            elif item["sort_key"].startswith("deletion_"):
                logger.warning("Encountered a post deletion item")
                self._enqueue_post_deletion(cast(DynamoPostDeletion, item))
            elif item["sort_key"].startswith("analytics_"):
                self._enqueue_stats_update(cast(PostAnalyticsRow, item))
            else:
                logger.error("Unrecognized event type")

        return results.get("LastEvaluatedKey")

    def _enqueue_scheduled_post(self, item: DynamoStandalonePost):
        entity_post_limit = self._subscription_manager.get_subscription_or_default(
            item["principal_id"]
        ).get_post_limit()

        if entity_post_limit is not None:
            date = get_datetime_from_iso_string(item["scheduled_date"])
            if (
                self._usage_manager.get_cumulative_monthly_completed_posts(
                    item["principal_id"], date
                )
                >= entity_post_limit
            ):
                self._cancel_post(item)
                return

        self._enqueue_post(item)

    def _enqueue_post(self, item: DynamoStandalonePost):
        # TODO: This should probably use scheduler
        self._dynamo_adapter.update(
            {"name": "principal_id", "value": item["principal_id"]},
            {
                "name": "sort_key",
                "value": item["sort_key"],
            },
            {"status": PostStatus.PENDING},
        )
        self._enqueue_item(item)

    def _cancel_post(self, item: DynamoStandalonePost):
        self._dynamo_adapter.update(
            {"name": "principal_id", "value": item["principal_id"]},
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
            MessageBody=json.dumps(message, default=default_type_error_handler),
            MessageAttributes={
                "Version": {"StringValue": "0", "DataType": "String"},
                "RequestedBy": {
                    "StringValue": post_item["principal_id"],
                    "DataType": "String",
                },
            },
        )

    def _enqueue_post_deletion(self, deletion_item: DynamoPostDeletion):
        message: ConditionalDeletePostPayload = {
            "event_type": "deletion",
            "principal_id": deletion_item["principal_id"],
            "analytics_sort_key": deletion_item["analytics_sort_key"],
            "reddit_id": deletion_item["reddit_id"],
            "account": deletion_item["account"],
            "karma_threshold": deletion_item["karma_threshold"],
        }
        self._sqs_adapter.send_message(
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(message, default=default_type_error_handler),
            MessageAttributes={
                "Version": {"StringValue": "0", "DataType": "String"},
                "RequestedBy": {
                    "StringValue": deletion_item["principal_id"],
                    "DataType": "String",
                },
            },
        )

    def _enqueue_stats_update(self, update_row: PostAnalyticsRow):
        message: UpdateStatsPayload = {
            "event_type": "update-stats",
            "principal_id": update_row["principal_id"],
            "sort_key": update_row["sort_key"],
            "account": update_row["account"],
            "current_times_refreshed": update_row["times_refreshed"],
            "reddit_post_id": update_row["reddit_id"],
            "posted_date": update_row["posted_date"],
            "deleted": update_row["deleted"],
        }
        self._sqs_adapter.send_message(
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(message, default=default_type_error_handler),
            MessageAttributes={
                "Version": {"StringValue": "0", "DataType": "String"},
                "RequestedBy": {
                    "StringValue": update_row["principal_id"],
                    "DataType": "String",
                },
            },
        )


def _encode_v0_message(
    dynamo_formatted_post: DynamoStandalonePost,
) -> NewPostPayload:
    return {
        "event_type": "post",
        "principal_id": dynamo_formatted_post["principal_id"],
        "context_id": dynamo_formatted_post["context_id"],
        "user_id": dynamo_formatted_post["created_by"],
        "id": dynamo_formatted_post["id"],
        "sort_key": dynamo_formatted_post["sort_key"],
        "account": dynamo_formatted_post["account"],
        "content": dynamo_formatted_post["content"],
        "deletion_options": dynamo_formatted_post["deletion_options"],
    }
