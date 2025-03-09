import asyncio
import json
import logging
from typing import Final

from asyncpraw import Reddit
from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler

from shared.alerts import send_alert
from shared.analytics import AnalyticsManager
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent, SqsMessage
from shared.aws.secret import get_typed_secret
from shared.aws.sqs import SqsAdapter
from shared.config import ConfigGetter
from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.emails import EmailSender, EmailTemplate
from shared.environment import get_application_stage_name, require
from shared.events.model import generate_batch_item_failures
from shared.reddit.accessor import (
    RedditAccountDisconnectedError,
    TokenDeauthorizedError,
    get_async_praw_for_service_account,
    get_async_praw_with_accessor,
)
from shared.reddit.authorization import (
    AlreadyDeauthorizedError,
    RedditConnectionsAccessor,
)
from shared.reddit.client import RedditClient, RedditSecret
from shared.reddit.scheduler import RedditScheduler
from shared.scheduling.scheduler import PostScheduler
from shared.subscription import SubscriptionManager
from shared.thirdparty.imgur import ImgurClient
from shared.thirdparty.imgvault.api import ImgvaultKey
from shared.thirdparty.imgvault.authorizer import (
    ImgvaultConnectionsAccessor,
    ImgvaultSecret,
)
from shared.thirdparty.redgifs.authorizer import (
    RedgifsAuthorizer,
    RedgifsConnectionsAccessor,
    RedgifsSecret,
)
from shared.uploads import UploadHandler
from shared.user import NativeUserManager

from .config import DEFAULT_CONFIG, RedditPostSubmissionServiceConfig
from .context import SubmissionContext
from .events.common import initialize_client, is_account_suspended
from .events.delete import delete_if_necessary, mark_deletion_as_failed
from .events.post import cancel_post, post_to_reddit, reschedule_post
from .events.stats import update_post_stats, update_post_stats_no_op
from .model import SubmissionServiceMessageTypes

STAGE: Final = get_application_stage_name()

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")
BASE_API_ENDPOINT: Final = require("BASE_API_ENDPOINT")
DEBUG: Final = STAGE != "prod"
POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
REDDIT_SECRET_NAME: Final = require("REDDIT_SECRET_NAME")
CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")
SUBSCRIPTIONS_TABLE_NAME: Final = require("SUBSCRIPTIONS_TABLE_NAME")
IMGUR_CLIENT_ID: Final = require("IMGUR_CLIENT_ID")
DATE_INDEX_NAME: Final = require("DATE_INDEX_NAME")
THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME: Final = require(
    "THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME"
)
REDGIFS_SECRET_NAME: Final = require("REDGIFS_SECRET_NAME")
IMGVAULT_SECRET_NAME: Final = require("IMGVAULT_SECRET_NAME")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
_SEND_EMAIL_QUEUE_URL: Final = require("SEND_EMAIL_QUEUE_URL")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")


logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
# These are really noisy and have distracting messages
logging.getLogger("aws_embedded_metrics").setLevel(logging.WARNING)
logging.getLogger("aws_xray_sdk").setLevel(logging.ERROR)
logging.getLogger("botocore.credentials").setLevel(logging.WARNING)
logging.getLogger("codeguru_profiler_agent").setLevel(logging.WARNING)

tracer: Final = Tracer(service="PostSubmitterService")


_social_accounts_adapter: Final = DynamoAdapter(SOCIAL_ACCOUNTS_TABLE_NAME)
_reddit_secret: Final = get_typed_secret(REDDIT_SECRET_NAME, RedditSecret)
_redgifs_secret: Final = get_typed_secret(REDGIFS_SECRET_NAME, RedgifsSecret)
_imgvault_secret: Final = get_typed_secret(IMGVAULT_SECRET_NAME, ImgvaultSecret)
_accessor: Final = RedditConnectionsAccessor(
    reddit_table_adapter=_social_accounts_adapter,
    base_api_endpoint=BASE_API_ENDPOINT,
    reddit_secret=_reddit_secret,
    reddit_client=RedditClient(_reddit_secret),
)
_imgur_upload_client: Final = ImgurClient(IMGUR_CLIENT_ID)
_post_table_adapter: Final = DynamoAdapter(POST_TABLE_NAME)
_scheduler: Final = PostScheduler(_post_table_adapter, DATE_INDEX_NAME)
_analytics_manager: Final = AnalyticsManager(_post_table_adapter, _scheduler)
_content_dynamo_adapter: Final = DynamoAdapter(CONTENT_FILESYSTEM_TABLE_NAME)
_content_filesystem: Final = ContentFilesystem(
    _content_dynamo_adapter, TagManager(_content_dynamo_adapter), None
)
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_subscription_manager: Final = SubscriptionManager(
    DynamoAdapter(SUBSCRIPTIONS_TABLE_NAME), _get_app_config
)
_third_party_upload_tracker_table_adapter: Final = DynamoAdapter(
    THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME
)
_imgur_uploader: Final = UploadHandler(
    inner_uploader=_imgur_upload_client,
    provider_name="imgur",
    table_adapter=_third_party_upload_tracker_table_adapter,
)
_redgifs_account_accessor: Final = RedgifsConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_adapter,
    authorizer=RedgifsAuthorizer(
        redgifs_secret=_redgifs_secret, own_base_api_endpoint=BASE_API_ENDPOINT
    ),
)
_imgvault_account_accessor: Final = ImgvaultConnectionsAccessor(
    broker_key=ImgvaultKey(_imgvault_secret["id"], _imgvault_secret["secret"]),
    social_accounts_table_adapter=_social_accounts_adapter,
)
_email_queue_adapter: Final = SqsAdapter(_SEND_EMAIL_QUEUE_URL)
_email_sender: Final = EmailSender(_email_queue_adapter)
_user_manager: Final = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))

# TODO: There is no AWS Lambda timeout handling here to keep events in a clean state. If the event hits the timeout,
# any events still running will be in an inconsistent state, and all messages processed will hit the DLQ. (I can
# copy this timeout handler code from Shreddit.)


@tracer.capture_lambda_handler
@with_lambda_profiler("PostSubmitter")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]
    failures: list[str] = []

    context = SubmissionContext(
        RedditScheduler(_scheduler),
        _content_filesystem,
        _imgur_uploader,
        _analytics_manager,
        _subscription_manager,
        _redgifs_account_accessor,
        _imgvault_account_accessor,
        _third_party_upload_tracker_table_adapter,
    )

    try:
        service_config: RedditPostSubmissionServiceConfig = _get_app_config()[
            "service"
        ]["reddit_post_submission_service"]
    except Exception:
        logger.exception(
            "Failed to retrieve service config, using default service config as a fallback"
        )
        service_config = DEFAULT_CONFIG

    failures = asyncio.run(_process_records(records, context, service_config))

    return generate_batch_item_failures(failures)


async def _process_records(
    records: list[SqsMessage],
    context: SubmissionContext,
    service_config: RedditPostSubmissionServiceConfig,
):
    if service_config["suspension_detection"]["enabled"]:
        logger.info("Reddit account suspension detection is enabled")
        try:
            service_praw = get_async_praw_for_service_account(
                reddit_secret=_reddit_secret,
                accessor=_accessor,
                service_account_identifier="indexing_sfw",
            )
            try:
                await service_praw.auth.scopes()
            except Exception:
                logger.exception("Failed to get tokens for service Reddit account")
                await service_praw.close()
                service_praw = None
        except Exception:
            logger.exception("Failed to load the service-wide praw account")
            service_praw = None
    else:
        service_praw = None
        logger.info("Reddit account suspension detection is disabled")

    tasks = [_process_record(record, context, service_praw) for record in records]
    results = await asyncio.gather(*tasks)
    ret = [result for result in results if result is not None]

    if service_praw is not None:
        await service_praw.close()

    return ret


async def _process_record(
    record: SqsMessage, context: SubmissionContext, service_praw: Reddit | None
):
    try:
        event_body: SubmissionServiceMessageTypes = json.loads(record["body"])
        await _run_event(event_body, context, service_praw)
    except Exception:
        # TODO: Push an event back by X amount of time, update fire time, and denote as delayed in the UI
        logger.exception("Completely unhandled exception during a post event")
        return record["messageId"]


async def _run_event(
    event_body: SubmissionServiceMessageTypes,
    context: SubmissionContext,
    service_praw: Reddit | None,
):
    entity_id = event_body["entity_id"]
    account_name = event_body["account"]
    event_type = event_body["event_type"]

    logger.info(
        "Processing %s event for u/%s (entity %s); full event body: %s",
        event_type,
        account_name,
        entity_id,
        event_body,
    )

    tracer.put_annotation("principal", entity_id)
    tracer.put_annotation("reddit_account", account_name)
    tracer.put_annotation("operation", event_type)

    try:
        with get_async_praw_with_accessor(
            reddit_secret=_reddit_secret,
            accessor=_accessor,
            entity_id=entity_id,
            account_name=account_name,
        ) as client:
            initalize_client_result = await initialize_client(
                client, entity_id, account_name
            )

            if initalize_client_result["type"] == "error":
                if initalize_client_result["code"] == "revoked_token":
                    try:
                        _accessor.mark_account_as_deauthorized(entity_id, account_name)
                    except AlreadyDeauthorizedError:
                        pass
                    else:
                        _send_account_deauthorized_email(context, event_body)
                    _handle_praw_authentication_failure(context, event_body)
                    return
                elif initalize_client_result["code"] == "transient_failure":
                    _handle_transient_praw_failure(context, event_body)
                    return
                else:
                    _handle_other_praw_failure(context, event_body)
                    return

            if service_praw is not None and await is_account_suspended(
                service_praw, account_name
            ):
                _handle_account_suspended_failure(context, event_body)
                return

            if event_body["event_type"] == "post":
                is_user_paid = (
                    context.subscription_manager.get_subscription(
                        event_body["entity_id"]
                    )
                    is not None
                )
                await post_to_reddit(
                    client,
                    event_body,
                    context,
                    _accessor.get_account_settings(entity_id, account_name),
                    is_user_paid=is_user_paid,
                )
            elif event_body["event_type"] == "deletion":
                await delete_if_necessary(client, event_body, context)
            elif event_body["event_type"] == "update-stats":
                await update_post_stats(client, event_body, context)
            else:
                logger.error('Event type "%s" unrecognized')
    except TokenDeauthorizedError:
        _handle_praw_authentication_failure(context, event_body)
    except RedditAccountDisconnectedError:
        _handle_account_removed_failure(context, event_body)


def _handle_praw_authentication_failure(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    logger.warning(
        "Authentication for PRAW failed for entity %s, account %s",
        event_body["entity_id"],
        event_body["account"],
    )
    if event_body["event_type"] == "post":
        cancel_post(context, event_body, "PD_REDDIT_AUTH_REVOKED")
    elif event_body["event_type"] == "deletion":
        mark_deletion_as_failed(context, event_body, "PD_REDDIT_AUTH_REVOKED")
    elif event_body["event_type"] == "update-stats":
        update_post_stats_no_op(event_body, context)


def _handle_account_removed_failure(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    logger.warning(
        "Reddit account %s does not exist for entity %s, it was probably removed by the user",
        event_body["account"],
        event_body["entity_id"],
    )
    if event_body["event_type"] == "post":
        cancel_post(context, event_body, "PD_REDDIT_ACCOUNT_REMOVED")
    elif event_body["event_type"] == "deletion":
        mark_deletion_as_failed(context, event_body, "PD_REDDIT_ACCOUNT_REMOVED")
    elif event_body["event_type"] == "update-stats":
        update_post_stats_no_op(event_body, context)


def _handle_account_suspended_failure(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    account = event_body["account"]
    entity_id = event_body["entity_id"]

    if event_body["event_type"] == "post":
        logger.warning(
            "Failed to submit a post for %s (%s) because the account was detected as suspended from Reddit; %s",
            account,
            entity_id,
            event_body,
        )
        send_alert(
            f"PostSubmissionService: Account u/{account} ({entity_id}) failed to submit a post because the account is suspended from Reddit"
        )
        cancel_post(context, event_body, "PD_REDDIT_ACCOUNT_SUSPENDED")
    elif event_body["event_type"] == "deletion":
        logger.warning(
            "Failed to attempt an automated post deletion check for %s (%s) because the account was detected as suspended from Reddit; %s",
            account,
            entity_id,
            event_body,
        )
        send_alert(
            f"PostSubmissionService: Account u/{account} ({entity_id}) failed to perform an automated post deletion check because the account is suspended from Reddit"
        )
        mark_deletion_as_failed(context, event_body, "PD_REDDIT_ACCOUNT_SUSPENDED")
    elif event_body["event_type"] == "update-stats":
        logger.warning(
            "Failed to update post analytics for a post for %s (%s) because the account was detected as suspended from Reddit; %s",
            account,
            entity_id,
            event_body,
        )
        update_post_stats_no_op(event_body, context)


def _handle_transient_praw_failure(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    logger.warning(
        "Failed to create a PRAW instance for entity %s, account %s",
        event_body["entity_id"],
        event_body["account"],
    )
    if event_body["event_type"] == "post":
        reschedule_post(context, event_body, time_in_minutes=5)
    elif event_body["event_type"] == "deletion":
        mark_deletion_as_failed(context, event_body, "PD_REDDIT_UNAVAILABLE")
    elif event_body["event_type"] == "update-stats":
        update_post_stats_no_op(event_body, context)


def _handle_other_praw_failure(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    logger.warning(
        "Failed to create a PRAW instance for entity %s, account %s",
        event_body["entity_id"],
        event_body["account"],
    )
    if event_body["event_type"] == "post":
        cancel_post(context, event_body, "PD_REDDIT_AUTH_REVOKED")
    elif event_body["event_type"] == "deletion":
        mark_deletion_as_failed(context, event_body, "PD_REDDIT_AUTH_REVOKED")
    elif event_body["event_type"] == "update-stats":
        update_post_stats_no_op(event_body, context)


def _send_account_deauthorized_email(
    context: SubmissionContext, event_body: SubmissionServiceMessageTypes
):
    if event_body["event_type"] == "post":
        post = context.scheduler.get_raw_post_with_entity_id(
            event_body["entity_id"], event_body["sort_key"]
        )
        if not post:
            return
        template: EmailTemplate = {
            "type": "reddit-account-deauthorized-on-post-attempt",
            "reddit_account_name": event_body["account"],
            "post_title": post["content"]["title"],
            "subreddit_name": post["content"]["subreddit"],
        }
    elif event_body["event_type"] == "deletion":
        post = context.scheduler.get_raw_post_with_entity_id(
            event_body["entity_id"], event_body["post_sort_key"]
        )
        if not post:
            return
        template: EmailTemplate = {
            "type": "reddit-account-deauthorized-on-deletion-attempt",
            "reddit_account_name": event_body["account"],
            "post_title": post["content"]["title"],
            "subreddit_name": post["content"]["subreddit"],
        }
    elif event_body["event_type"] == "update-stats":
        post = context.scheduler.get_raw_post_with_entity_id(
            event_body["entity_id"], event_body["post_sort_key"]
        )
        if not post:
            return
        template: EmailTemplate = {
            "type": "reddit-account-deauthorized-on-analytics-update-attempt",
            "reddit_account_name": event_body["account"],
            "post_title": post["content"]["title"],
            "subreddit_name": post["content"]["subreddit"],
        }
    else:
        return

    user = _user_manager.get_user(event_body["entity_id"])

    _email_sender.enqueue_email(
        template=template,
        recipient_email=user.email,
        recipient_name=user.name,
        config_set_name="Notification",
    )
