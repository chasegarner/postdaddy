import logging

from .enqueue import PostEnqueuer
from shared.subscription import SubscriptionManager
from shared.types import LambdaContext, LambdaEventBridgeEvent
from shared.usage import UsageManager
from shared.util import require


DEBUG = require("STAGE") != "prod"
POST_TABLE_NAME = require("POST_TABLE_NAME")
DATE_INDEX_NAME = require("DATE_INDEX_NAME")
SQS_ENDPOINT = require("POST_QUEUE_URL")
USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


# TODO: Metric the total time of this operation
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    if not _is_scheduled_event(event):
        raise RuntimeError(
            "Post SQS loader function called outside of an EventBridge context"
        )

    event_iso_date = event["time"]

    usage_manager = UsageManager(USAGE_TABLE_NAME)
    subscription_manager = SubscriptionManager(SUBSCRIPTION_TABLE_NAME)

    logger.info("Running post enqueue event for %s", event_iso_date)
    PostEnqueuer(
        POST_TABLE_NAME,
        DATE_INDEX_NAME,
        SQS_ENDPOINT,
        usage_manager,
        subscription_manager,
    ).enqueue_for_timestamp(event_iso_date)


def _is_scheduled_event(event: LambdaEventBridgeEvent):
    return event.get("detail-type") == "Scheduled Event"
