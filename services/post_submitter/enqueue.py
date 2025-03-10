import json
import logging
from typing import TYPE_CHECKING, Final

import boto3

from shared.alerts import send_alarm
from shared.analytics import RedditPostAnalytics
from shared.aws.dynamo import DynamoItemType
from shared.date import get_datetime_from_iso_string
from shared.post_model import LifecycleStatus
from shared.reddit.authorization import ReadOnlyRedditConnectionsAccessor
from shared.reddit.post_model import RedditPost, RedditPostDeletion
from shared.scheduling.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.usage import UsageManager
from shared.user import NativeUserManager
from shared.util import default_type_error_handler

from .model import ConditionalDeletePostPayload, NewPostPayload, UpdateStatsPayload

if TYPE_CHECKING:
    from mypy_boto3_sqs import SQSClient


_ENTITY_ID_LITERAL: Final = "entity_id"

logger: Final = logging.getLogger(__name__)


class PostEnqueuer:
    def __init__(
        self,
        scheduler: PostScheduler,
        queue_url: str,
        usage_manager: UsageManager,
        subscription_manager: SubscriptionManager,
        user_manager: NativeUserManager,
        reddit_connections_accessor: ReadOnlyRedditConnectionsAccessor,
    ):
        self._scheduler = scheduler
        self._sqs_adapter: SQSClient = boto3.client("sqs")
        self._queue_url = queue_url
        self._usage_manager = usage_manager
        self._subscription_manager = subscription_manager
        self._user_manager = user_manager
        self._reddit_connections_accessor = reddit_connections_accessor

    def enqueue_for_timestamp(self, iso_timestamp: str):
        accounts_posting_in_timeslot: set[str] = set()
        # TODO: Metric the number of pages per run event
        last_key = self._enqueue_page(iso_timestamp, accounts_posting_in_timeslot)
        while last_key is not None:
            last_key = self._enqueue_page(
                iso_timestamp, accounts_posting_in_timeslot, last_key
            )

    def _enqueue_page(
        self,
        iso_timestamp: str,
        accounts_posting_in_timeslot: set[str],
        last_key: DynamoItemType | None = None,
    ):
        items, last_key = self._scheduler.get_items_to_enqueue(iso_timestamp, last_key)

        logger.warning("%s item(s) found", len(items))

        for item in items:
            if item["service"] == "reddit":
                if item["type"] == "standalone":
                    self._enqueue_scheduled_post(item, accounts_posting_in_timeslot)
                elif item["type"] == "deletion":
                    logger.warning("Encountered a post deletion item")
                    self._enqueue_post_deletion(item)
                elif item["type"] == "analytics":
                    self._enqueue_stats_update(item)
                else:
                    logger.error("Unrecognized event type")
            else:
                logger.error("Post service %s is not supported yet", item["service"])

        return last_key

    def _enqueue_scheduled_post(
        self, item: RedditPost, accounts_posting_in_timeslot: set[str]
    ):
        entity_account_key = (
            f"{item['entity_id']}:reddit:{item['content']['account']}".lower()
        )

        if entity_account_key in accounts_posting_in_timeslot:
            self._scheduler.mark_post_as_canceled(
                item, "PD_MORE_THAN_ONE_POST_IN_TIMESLOT"
            )
            return
        else:
            accounts_posting_in_timeslot.add(entity_account_key)

        subscription = self._subscription_manager.get_subscription(
            item[_ENTITY_ID_LITERAL]
        )
        account_limits = self._subscription_manager.get_limits(
            subscription,
            email_verified=self._user_manager.get_user(
                item[_ENTITY_ID_LITERAL]
            ).email_verified,
        )

        entity_post_limit = account_limits["monthly_posts"]

        if entity_post_limit is not None:
            date = get_datetime_from_iso_string(item["scheduled_date"])
            if (
                self._usage_manager.get_post_count_for_period(
                    item[_ENTITY_ID_LITERAL], date, "completed"
                )
                >= entity_post_limit
            ):
                self._scheduler.mark_post_as_canceled(item, "PD_POST_LIMIT_EXCEEDED")
                return

        account_connection_limit = account_limits["reddit_accounts"]

        if account_connection_limit is not None:
            subscriber_account_count = (
                self._reddit_connections_accessor.get_number_of_connected_accounts(
                    item[_ENTITY_ID_LITERAL]
                )
            )
            if subscriber_account_count > account_connection_limit:
                self._scheduler.mark_post_as_canceled(
                    item, "PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED"
                )
                return

        if item["lifecycle"] != LifecycleStatus.SCHEDULED:
            logger.error(
                "Precondition error: PostLoaderServce received a post to enqueue that's not in the SCHEDULED lifecycle status, post: %s",
                item,
            )
            send_alarm(
                f"Precondition error: PostLoaderServce received a post (keys: {item['entity_id']}, {item['sort_key']}) to enqueue that's not in the SCHEDULED lifecycle status, see logs for more details"
            )
            return

        self._enqueue_post(item)

    def _enqueue_post(self, item: RedditPost):
        self._scheduler.mark_post_as_pending(item)
        self._enqueue_item(item)

    def _enqueue_item(self, post_item: RedditPost):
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

    def _enqueue_post_deletion(self, deletion_item: RedditPostDeletion):
        message: ConditionalDeletePostPayload = {
            "event_type": "deletion",
            _ENTITY_ID_LITERAL: deletion_item[_ENTITY_ID_LITERAL],
            "analytics_sort_key": deletion_item["analytics_sort_key"],
            "post_sort_key": deletion_item["post_sort_key"],
            "reddit_id": deletion_item["deletion"]["reddit_id"],
            "account": deletion_item["deletion"]["account"],
            "karma_threshold": deletion_item["deletion"]["karma_threshold"],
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

    def _enqueue_stats_update(self, update_row: RedditPostAnalytics):
        message: UpdateStatsPayload = {
            "event_type": "update-stats",
            _ENTITY_ID_LITERAL: update_row[_ENTITY_ID_LITERAL],
            "sort_key": update_row["sort_key"],
            "post_sort_key": update_row["post_sort_key"],
            "account": update_row["analytics"]["account"],
            "current_times_refreshed": update_row["times_refreshed"],
            "reddit_post_id": update_row["analytics"]["reddit_id"],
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
    dynamo_formatted_post: RedditPost,
) -> NewPostPayload:
    return {
        "event_type": "post",
        _ENTITY_ID_LITERAL: dynamo_formatted_post[_ENTITY_ID_LITERAL],
        "context_id": dynamo_formatted_post["context_id"],
        "user_id": dynamo_formatted_post["created_by"],
        "id": dynamo_formatted_post["id"],
        "sort_key": dynamo_formatted_post["sort_key"],
        "account": dynamo_formatted_post["content"]["account"],
    }
