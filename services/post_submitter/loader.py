import logging

from shared.config import RootConfig, get_main_configuration
from shared.dynamo import DynamoAdapter
from shared.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.types import (
    LambdaContext,
    LambdaEventBridgeEvent,
    verify_running_in_eventbridge,
)
from shared.usage import UsageManager
from shared.user import NativeUserManager
from shared.util import get_application_stage_name, require

from .enqueue import PostEnqueuer

STAGE = get_application_stage_name()

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

DEBUG = STAGE != "prod"
POST_TABLE_NAME = require("POST_TABLE_NAME")
DATE_INDEX_NAME = require("DATE_INDEX_NAME")
REDDIT_POST_QUEUE_URL = require("REDDIT_POST_QUEUE_URL")
USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)

_app_config: RootConfig = get_main_configuration()
_user_manager = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))
_post_scheduler = PostScheduler(DynamoAdapter(POST_TABLE_NAME), DATE_INDEX_NAME)


# TODO: Metric the total time of this operation
@verify_running_in_eventbridge
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    global _app_config  # noqa: PLW0603
    _app_config = get_main_configuration()
    event_iso_date = event["time"]

    usage_manager = UsageManager(DynamoAdapter(USAGE_TABLE_NAME))
    subscription_manager = SubscriptionManager(
        DynamoAdapter(SUBSCRIPTION_TABLE_NAME), _app_config
    )

    logger.info("Running post enqueue event for %s", event_iso_date)
    PostEnqueuer(
        _post_scheduler,
        REDDIT_POST_QUEUE_URL,
        usage_manager,
        subscription_manager,
        _user_manager,
    ).enqueue_for_timestamp(event_iso_date, _app_config["limits"])
