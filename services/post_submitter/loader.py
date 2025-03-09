import logging
from typing import Final

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import (
    LambdaContext,
    LambdaEventBridgeEvent,
    verify_running_in_eventbridge,
)
from shared.config import ConfigGetter
from shared.environment import get_application_stage_name, require
from shared.reddit.authorization import ReadOnlyRedditConnectionsAccessor
from shared.scheduling.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.usage import UsageManager
from shared.user import NativeUserManager

from .enqueue import PostEnqueuer

STAGE: Final = get_application_stage_name()

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

DEBUG: Final = STAGE != "prod"
POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
DATE_INDEX_NAME: Final = require("DATE_INDEX_NAME")
REDDIT_POST_QUEUE_URL: Final = require("REDDIT_POST_QUEUE_URL")
USAGE_TABLE_NAME: Final = require("USAGE_TABLE_NAME")
SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)

_config_getter: Final = ConfigGetter(_APP_CONFIG_BUCKET)
_user_manager: Final = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))
_post_scheduler: Final = PostScheduler(DynamoAdapter(POST_TABLE_NAME), DATE_INDEX_NAME)
_reddit_connections_accessor: Final = ReadOnlyRedditConnectionsAccessor(
    DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
)


# TODO: Metric the total time of this operation
@verify_running_in_eventbridge
def handler(event: LambdaEventBridgeEvent, _context: LambdaContext):
    event_iso_date = event["time"]

    usage_manager = UsageManager(DynamoAdapter(USAGE_TABLE_NAME))
    subscription_manager = SubscriptionManager(
        DynamoAdapter(SUBSCRIPTION_TABLE_NAME), _config_getter.get_app_config
    )

    logger.info("Running post enqueue event for %s", event_iso_date)
    PostEnqueuer(
        _post_scheduler,
        REDDIT_POST_QUEUE_URL,
        usage_manager,
        subscription_manager,
        _user_manager,
        _reddit_connections_accessor,
    ).enqueue_for_timestamp(event_iso_date)
