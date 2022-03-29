import logging
from typing import Any

from .enqueue import PostEnqueuer
from shared.types import LambdaEventBridgeEvent
from shared.util import require


DEBUG = require("STAGE") == "beta"
POST_TABLE_NAME = require("POST_TABLE_NAME")
DATE_INDEX_NAME = require("DATE_INDEX_NAME")
SQS_ENDPOINT = require("POST_QUEUE_URL")
USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")

logger = logging.getLogger(__name__)


# TODO: Metric the total time of this operation
def handler(event: LambdaEventBridgeEvent, _context: Any):
    if not _is_scheduled_event(event):
        raise RuntimeError(
            "Post SQS loader function called outside of an EventBridge context"
        )

    event_iso_date = event["time"]

    logger.info("Running post enqueue event for %s", event_iso_date)
    PostEnqueuer(POST_TABLE_NAME, DATE_INDEX_NAME, SQS_ENDPOINT).enqueue_for_timestamp(
        event_iso_date
    )


def _is_scheduled_event(event: LambdaEventBridgeEvent):
    return event.get("detail-type") == "Scheduled Event"
