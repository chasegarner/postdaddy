import json
import logging
from typing import Any, cast

import boto3
from mypy_boto3_sqs import SQSClient

from shared.analytics import PostAnalyticsRow
from shared.config import LimitsModel
from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.post_model import DynamoPostDeletion, DynamoStandalonePost, PostStatus
from shared.subscription import SubscriptionManager
from shared.usage import UsageManager
from shared.user import UserManager
from shared.util import default_type_error_handler, get_datetime_from_iso_string

from .model import ConditionalDeletePostPayload, NewPostPayload, UpdateStatsPayload

_ENTITY_ID_LITERAL = "entity_id"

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
        user_manager: UserManager,
    ):
        self._dynamo_adapter = DynamoAdapter(table_name)
        self._date_index_name = date_index_name
        self._sqs_adapter: SQSClient = boto3.client("sqs")  # type: ignore
        self._queue_url = queue_url
        self._usage_manager = usage_manager
        self._subscription_manager = subscription_manager
        self._user_manager = user_manager

    def enqueue_for_timestamp(self, iso_timestamp: str, limits_config: LimitsModel):
        # TODO: Metric the number of pages per run event
        last_key = self._enqueue_page(iso_timestamp, limits_config)
        while last_key is not None:  # type: ignore
            last_key = self._enqueue_page(iso_timestamp, limits_config, last_key)

    def _enqueue_page(
        self,
        iso_timestamp: str,
        limits_config: LimitsModel,
        last_key: dict[str, Any] | None = None,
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
                self._enqueue_scheduled_post(
                    cast(DynamoStandalonePost, item), limits_config
                )
            elif item["sort_key"].startswith("deletion_"):
                logger.warning("Encountered a post deletion item")
                self._enqueue_post_deletion(cast(DynamoPostDeletion, item))
            elif item["sort_key"].startswith("analytics_"):
                self._enqueue_stats_update(cast(PostAnalyticsRow, item))
            else:
                logger.error("Unrecognized event type")

        return results.get("LastEvaluatedKey")

    def _enqueue_scheduled_post(
        self, item: DynamoStandalonePost, limits_config: LimitsModel
    ):
        subscription = self._subscription_manager.get_subscription(
            item[_ENTITY_ID_LITERAL]
        )
        entity_post_limit = self._subscription_manager.get_limits(
            subscription,
            limits_config,
            self._user_manager.is_email_verified(item[_ENTITY_ID_LITERAL]),
        )["monthly_posts"]

        if entity_post_limit is not None:
            date = get_datetime_from_iso_string(item["scheduled_date"])
            if (
                self._usage_manager.get_cumulative_monthly_completed_posts(
                    item[_ENTITY_ID_LITERAL], date
                )
                >= entity_post_limit
            ):
                self._cancel_post(item)
                return

        self._enqueue_post(item)

    def _enqueue_post(self, item: DynamoStandalonePost):
        # TODO: This should use scheduler
        self._dynamo_adapter.update(
            {"name": _ENTITY_ID_LITERAL, "value": item[_ENTITY_ID_LITERAL]},
            {
                "name": "sort_key",
                "value": item["sort_key"],
            },
            {"status": PostStatus.PENDING},
        )
        self._enqueue_item(item)

    def _cancel_post(self, item: DynamoStandalonePost):
        # TODO: This should use scheduler
        self._dynamo_adapter.update(
            {"name": _ENTITY_ID_LITERAL, "value": item[_ENTITY_ID_LITERAL]},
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
                    "StringValue": post_item[_ENTITY_ID_LITERAL],
                    "DataType": "String",
                },
            },
        )

    def _enqueue_post_deletion(self, deletion_item: DynamoPostDeletion):
        message: ConditionalDeletePostPayload = {
            "event_type": "deletion",
            _ENTITY_ID_LITERAL: deletion_item[_ENTITY_ID_LITERAL],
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
                    "StringValue": deletion_item[_ENTITY_ID_LITERAL],
                    "DataType": "String",
                },
            },
        )

    def _enqueue_stats_update(self, update_row: PostAnalyticsRow):
        message: UpdateStatsPayload = {
            "event_type": "update-stats",
            _ENTITY_ID_LITERAL: update_row[_ENTITY_ID_LITERAL],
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
                    "StringValue": update_row[_ENTITY_ID_LITERAL],
                    "DataType": "String",
                },
            },
        )


def _encode_v0_message(
    dynamo_formatted_post: DynamoStandalonePost,
) -> NewPostPayload:
    return {
        "event_type": "post",
        _ENTITY_ID_LITERAL: dynamo_formatted_post[_ENTITY_ID_LITERAL],
        "context_id": dynamo_formatted_post["context_id"],
        "user_id": dynamo_formatted_post["created_by"],
        "id": dynamo_formatted_post["id"],
        "sort_key": dynamo_formatted_post["sort_key"],
        "account": dynamo_formatted_post["account"],
        "content": dynamo_formatted_post["content"],
        "deletion_options": dynamo_formatted_post["deletion_options"],
    }
