import asyncio
import json
import logging

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler  # type: ignore

from shared.analytics import AnalyticsManager
from shared.content.filesystem import ContentFilesystem
from shared.content.tags import TagManager
from shared.dynamo import DynamoAdapter
from shared.events.model import generate_batch_item_failures
from shared.metrics import Timer, use_async_metrics
from shared.reddit.accessor import get_async_praw_with_accessor
from shared.reddit.authorization import RedditConnectionsAccessor
from shared.reddit.client import RedditClient, RedditSecret
from shared.scheduler import PostScheduler
from shared.secret import get_typed_secret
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
from shared.types import LambdaContext, LambdaSqsEvent, SqsMessage
from shared.uploads import UploadHandler
from shared.util import require

from .context import SubmissionContext
from .events.delete import delete_if_necessary
from .events.post import cancel_post, post_to_reddit
from .events.stats import update_post_stats, update_post_stats_no_op
from .model import NonRetryableError, SubmissionServiceMessageTypes

STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

SOCIAL_ACCOUNTS_TABLE_NAME = require("SOCIAL_ACCOUNTS_TABLE_NAME")
BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
DEBUG = STAGE != "prod"
POST_TABLE_NAME = require("POST_TABLE_NAME")
REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
SUBSCRIPTIONS_TABLE_NAME = require("SUBSCRIPTIONS_TABLE_NAME")
IMGUR_CLIENT_ID = require("IMGUR_CLIENT_ID")
DATE_INDEX_NAME = require("DATE_INDEX_NAME")
THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME = require("THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME")
REDGIFS_SECRET_NAME = require("REDGIFS_SECRET_NAME")
IMGVAULT_SECRET_NAME = require("IMGVAULT_SECRET_NAME")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
tracer = Tracer(service="PostSubmitterService")


_social_accounts_adapter = DynamoAdapter(SOCIAL_ACCOUNTS_TABLE_NAME)
_reddit_secret = get_typed_secret(REDDIT_SECRET_NAME, RedditSecret)
_redgifs_secret = get_typed_secret(REDGIFS_SECRET_NAME, RedgifsSecret)
_imgvault_secret = get_typed_secret(IMGVAULT_SECRET_NAME, ImgvaultSecret)
_accessor = RedditConnectionsAccessor(
    reddit_table_adapter=_social_accounts_adapter,
    base_api_endpoint=BASE_API_ENDPOINT,
    reddit_secret=_reddit_secret,
    reddit_client=RedditClient(_reddit_secret),
)
_imgur_upload_client = ImgurClient(IMGUR_CLIENT_ID)
_post_table_adapter = DynamoAdapter(POST_TABLE_NAME)
_scheduler = PostScheduler(_post_table_adapter, DATE_INDEX_NAME)
_analytics_manager = AnalyticsManager(DynamoAdapter(POST_TABLE_NAME))
_content_dynamo_adapter = DynamoAdapter(CONTENT_FILESYSTEM_TABLE_NAME)
_content_filesystem = ContentFilesystem(
    _content_dynamo_adapter, TagManager(_content_dynamo_adapter), None
)
_subscription_manager = SubscriptionManager(DynamoAdapter(SUBSCRIPTIONS_TABLE_NAME))
_third_party_upload_tracker_table_adapter = DynamoAdapter(
    THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME
)
_imgur_uploader = UploadHandler(
    inner_uploader=_imgur_upload_client,
    provider_name="imgur",
    table_adapter=_third_party_upload_tracker_table_adapter,
)
_redgifs_account_accessor = RedgifsConnectionsAccessor(
    social_accounts_table_adapter=_social_accounts_adapter,
    authorizer=RedgifsAuthorizer(
        redgifs_secret=_redgifs_secret, own_base_api_endpoint=BASE_API_ENDPOINT
    ),
)
_imgvault_account_accessor = ImgvaultConnectionsAccessor(
    broker_key=ImgvaultKey(_imgvault_secret["id"], _imgvault_secret["secret"]),
    social_accounts_table_adapter=_social_accounts_adapter,
)


# TODO: If an event fails with an unhandled exception, it should be delated and noted as such.
# There should be no circumstance where events are allow to fall behind. (DLQ should never redrive
# either). They should be pushed back 30 mins on failure? Maybe exp backoff times? (eg: 30, 1hr, 2hr, etc)

# TODO: There is no AWS Lambda timeout handling here to keep events in a clean state. If the event hits the timeout,
# any events still running will be in an inconsistent state, and all messages processed will hit the DLQ. (I can
# copy this timeout handler code from Shreddit.)


@tracer.capture_lambda_handler  # type: ignore
@with_lambda_profiler("PostSubmitter")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]
    failures: list[str] = []

    context = SubmissionContext(
        _scheduler,
        _content_filesystem,
        _imgur_uploader,
        _analytics_manager,
        _subscription_manager,
        _redgifs_account_accessor,
        _imgvault_account_accessor,
        _third_party_upload_tracker_table_adapter,
    )

    failures = asyncio.run(_process_records(records, context))

    return generate_batch_item_failures(failures)


async def _process_records(records: list[SqsMessage], context: SubmissionContext):
    tasks = [_process_record(record, context) for record in records]
    results = await asyncio.gather(*tasks)
    return [result for result in results if result is not None]


async def _process_record(record: SqsMessage, context: SubmissionContext):
    try:
        event_body: SubmissionServiceMessageTypes = json.loads(record["body"])
        await _run_event(event_body, context)
    except NonRetryableError as e:
        logger.exception("Failed to handle a post event")
        if (
            e.send_to_dlq
        ):  # TODO: If this is the case, the DLQ should never be used for redrive. Events should be delayed instead.
            return record["messageId"]
    except Exception:
        # TODO: Push an event back by X amount of time, update fire time, and denote as delayed in the UI
        logger.exception("Completely unhandled exception during a post event")
        return record["messageId"]


async def _run_event(
    event_body: SubmissionServiceMessageTypes,
    context: SubmissionContext,
):
    entity_id = event_body["entity_id"]
    account_name = event_body["account"]
    tracer.put_annotation("principal", entity_id)
    tracer.put_annotation("reddit_account", account_name)
    tracer.put_annotation("operation", event_body["event_type"])
    try:
        client = get_async_praw_with_accessor(
            reddit_secret=_reddit_secret,
            accessor=_accessor,
            entity_id=entity_id,
            account_name=account_name,
        )
    except:
        logger.exception("Failed to create a PRAW instance")
        try:
            return _handle_praw_failure(event_body, context)
        except:
            if event_body["event_type"] == "post":
                logger.exception(
                    "Failed to handle the no PRAW fallback behavior, post ID %s may be in a limbo state",
                    event_body["id"],
                )
            raise
    async with use_async_metrics() as metrics:
        metrics.set_property("PrincipalId", entity_id)
        metrics.set_property("AccountName", account_name)
        try:
            if event_body["event_type"] == "post":
                logger.info(
                    "Submitting a %s post", event_body["content"]["body"]["type"]
                )
                metrics.put_dimensions({"Operation": "PostToReddit"})
                metrics.put_metric("Count", 1)
                metrics.set_property("PostUuid", event_body["id"])
                is_user_paid = (
                    context.subscription_manager.get_subscription(
                        event_body["entity_id"]
                    )
                    is not None
                )
                with Timer() as timer:
                    await post_to_reddit(
                        client,
                        event_body,
                        context,
                        _accessor.get_account_settings(entity_id, account_name),
                        is_user_paid,
                    )
                metrics.put_metric(
                    "Duration", timer.elapsed_time_in_milliseconds, "Milliseconds"
                )
                metrics.put_metric("Success", 1)
            elif event_body["event_type"] == "deletion":
                metrics.put_dimensions(
                    {"Operation": "DeletePostFromRedditIfApplicable"}
                )
                metrics.put_metric("Count", 1)
                with Timer() as timer:
                    await delete_if_necessary(client, event_body, context)
                metrics.put_metric(
                    "Duration", timer.elapsed_time_in_milliseconds, "Milliseconds"
                )
                metrics.put_metric("Success", 1)
            elif event_body["event_type"] == "update-stats":
                metrics.put_dimensions({"Operation": "UpdatePostStats"})
                metrics.put_metric("Count", 1)
                with Timer() as timer:
                    result = await update_post_stats(client, event_body, context)
                metrics.put_metric(
                    "Duration", timer.elapsed_time_in_milliseconds, "Milliseconds"
                )
                metrics.put_metric("Success" if result else "Failure", 1)
            else:
                metrics.put_dimensions({"Operation": "UnknownPostSubmitterOperation"})
                metrics.put_metric("Count", 1)
                logger.error('Event type "%s" unrecognized')
                metrics.put_metric("Success", 1)
        except Exception:
            metrics.put_metric("Failure", 1)
            raise


def _handle_praw_failure(
    event_body: SubmissionServiceMessageTypes, context: SubmissionContext
):
    if event_body["event_type"] == "post":
        # If we get here, it's likely that the user revoked their PostDaddy token, so just cancel it
        cancel_post(event_body, context)
    elif event_body["event_type"] == "deletion":
        pass
    elif event_body["event_type"] == "update-stats":
        # TODO: Maybe we can use an unauthenticated PRAW here? Or maybe a raw call to Reddit?
        update_post_stats_no_op(event_body, context)
