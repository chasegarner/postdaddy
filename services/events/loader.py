import json
import logging
from typing import TYPE_CHECKING, Any, Final

import boto3

from shared.aws.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.aws.lambda_types import (
    LambdaContext,
    LambdaEventBridgeEvent,
    verify_running_in_eventbridge,
)
from shared.environment import get_application_stage_name, require
from shared.util import default_type_error_handler

if TYPE_CHECKING:
    from mypy_boto3_sqs import SQSClient


DEBUG: Final = get_application_stage_name() != "prod"
EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
FIRE_DATE_INDEX_NAME: Final = require("FIRE_DATE_INDEX_NAME")
EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)


# TODO: Metric the total time of this operation
@verify_running_in_eventbridge
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    event_iso_date = event["time"]
    logger.info("Running event loader event for %s", event_iso_date)

    EventEnqueuer(
        DynamoAdapter(EVENT_TABLE_NAME), FIRE_DATE_INDEX_NAME, EVENT_QUEUE_URL
    ).enqueue_for_timestamp(event_iso_date)


class EventEnqueuer:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        date_index_name: str,
        queue_url: str,
    ):
        self._dynamo_adapter = table_adapter
        self._date_index_name = date_index_name
        self._sqs_adapter: SQSClient = boto3.client("sqs")
        self._queue_url = queue_url

    def enqueue_for_timestamp(self, iso_timestamp: str):
        # TODO: Metric the number of pages per run event
        last_key = self._enqueue_page(iso_timestamp)
        while last_key is not None:
            last_key = self._enqueue_page(iso_timestamp, last_key)

    def _enqueue_page(self, iso_timestamp: str, last_key: dict[str, Any] | None = None):
        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            last_key=last_key,
        )

        results = self._dynamo_adapter.query(
            query_args_builder.begins_with("sort_key", "event_")
        )
        items = results.get("Items", [])

        for item in items:
            self._enqueue_item(item)

        return results.get("LastEvaluatedKey")

    def _enqueue_item(self, post_item: Any):
        self._sqs_adapter.send_message(
            QueueUrl=self._queue_url,
            MessageBody=json.dumps(post_item, default=default_type_error_handler),
            MessageAttributes={
                "Version": {"StringValue": "0", "DataType": "String"},
                "Principal": {
                    "StringValue": post_item["principal_id"],
                    "DataType": "String",
                },
            },
        )
