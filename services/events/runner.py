import json
import logging
from typing import Final

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler

from events.handlers import (
    account,
    account_token_rotation,
    computed_usage,
    deletion,
    importer,
    subscription,
    tags,
    teams,
)
from events.handlers.reddit import post
from events.process_events import (
    run_one_time_event,
    run_recurring_scheduled_event,
    run_scheduled_event,
)
from shared.alerts import send_alarm
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent, SqsMessage
from shared.aws.secret import get_optional_typed_secret, get_secret, get_typed_secret
from shared.aws.sqs import SqsAdapter
from shared.config import ConfigGetter
from shared.content.uc_types import UcKeys
from shared.emails import EmailSender
from shared.environment import require
from shared.event_manager import (
    EventManager,
    is_one_time_event,
    is_recurring_scheduled_event,
    is_scheduled_event,
)
from shared.events.context import EventHandler, NextEventTimeHandler, RunnerContext
from shared.events.model import EventType, RawEvents, generate_batch_item_failures
from shared.lemonsqueezy.ls import LemonsqueezyKeys
from shared.marketing import ActiveCampaignSecret
from shared.metrics import use_metrics
from shared.reddit.client import RedditSecret
from shared.thirdparty.redgifs.authorizer import RedgifsSecret

_REDDIT_SECRET_NAME: Final = require("REDDIT_SECRET_NAME")
_REDGIFS_SECRET_NAME: Final = require("REDGIFS_SECRET_NAME")
_ACTIVE_CAMPAIGN_SECRET_NAME: Final = require("ACTIVE_CAMPAIGN_SECRET_NAME")
_LEMONSQUEEZY_SECRET_NAME: Final = require("LEMONSQUEEZY_SECRET_NAME")
_DOMAIN_NAME: Final = require("DOMAIN_NAME")
_BASE_API_ENDPOINT: Final = require("BASE_API_ENDPOINT")
_SOCIAL_ACCOUNTS_TABLE_NAME: Final = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
_POST_TABLE_INDEX_NAME: Final = require("POST_TABLE_INDEX_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
_TEAM_TABLE_NAME: Final = require("TEAM_TABLE_NAME")
_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_ALARM_TOPIC_ARN: Final = require("ALARM_TOPIC_ARN")
_IMPORT_REDDIT_POST_TABLE_NAME: Final = require("IMPORT_REDDIT_POST_TABLE_NAME")
_UC_SECRET_NAME: Final = require("UC_SECRET_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")
_SUBREDDIT_MANAGER_TABLE_NAME: Final = require("SUBREDDIT_MANAGER_TABLE_NAME")
_FILTER_TRACKER_TABLE_NAME: Final = require("FILTER_TRACKER_TABLE_NAME")
_USAGE_TABLE_NAME: Final = require("USAGE_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_USER_POOL_ID: Final = require("USER_POOL_ID")
_CUSTOMER_ANALYTICS_TABLE_NAME: Final = require("CUSTOMER_ANALYTICS_TABLE_NAME")
_MAXMIND_SECRET_NAME: Final = require("MAXMIND_SECRET_NAME")
_SEND_EMAIL_QUEUE_URL: Final = require("SEND_EMAIL_QUEUE_URL")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
_EMAIL_MARKETING_ENABLED: Final = require("EMAIL_MARKETING_ENABLED") == "true"

_lemonsqueezy_secret: Final = get_typed_secret(
    _LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys
)
_reddit_secret: Final = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_redgifs_secret: Final = get_typed_secret(_REDGIFS_SECRET_NAME, RedgifsSecret)
_active_campaign_secret: Final = get_optional_typed_secret(
    _ACTIVE_CAMPAIGN_SECRET_NAME, ActiveCampaignSecret
)
_ip_resolver_secret: Final = get_secret(_MAXMIND_SECRET_NAME)
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config


logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)
tracer: Final = Tracer(service="EventRunnerService")


_runner_context: Final = RunnerContext(
    reddit_secret=_reddit_secret,
    redgifs_secret=_redgifs_secret,
    active_campaign_secret=_active_campaign_secret,
    lemonsqueezy_secret=_lemonsqueezy_secret,
    social_accounts_adapter=DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME),
    post_table_name=_POST_TABLE_NAME,
    post_table_index_name=_POST_TABLE_INDEX_NAME,
    team_table_name=_TEAM_TABLE_NAME,
    users_table_name=_USERS_TABLE_NAME,
    email_sender=EmailSender(SqsAdapter(_SEND_EMAIL_QUEUE_URL)),
    event_manager=EventManager(
        SqsAdapter(_EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)
    ),
    import_reddit_post_table_name=_IMPORT_REDDIT_POST_TABLE_NAME,
    uc_secret=get_typed_secret(_UC_SECRET_NAME, UcKeys),
    content_filesystem_table_name=_CONTENT_FILESYSTEM_TABLE_NAME,
    subreddit_manager_table_name=_SUBREDDIT_MANAGER_TABLE_NAME,
    filter_tracker_table_name=_FILTER_TRACKER_TABLE_NAME,
    subscription_table_name=_SUBSCRIPTION_TABLE_NAME,
    base_api_endpoint=_BASE_API_ENDPOINT,
    usage_table_name=_USAGE_TABLE_NAME,
    config_getter=_get_app_config,
    user_pool_id=_USER_POOL_ID,
    customer_analytics_table_name=_CUSTOMER_ANALYTICS_TABLE_NAME,
    maxmind_secret=_ip_resolver_secret,
    email_marketing_enabled=_EMAIL_MARKETING_ENABLED,
)


def _build_event_handler_list(*handler_maps: dict[EventType, EventHandler]):
    all_event_handlers: dict[EventType, list[EventHandler]] = {}
    for handler_map in handler_maps:
        for event_type, handler in handler_map.items():
            try:
                all_event_handlers[event_type].append(handler)
            except KeyError:
                all_event_handlers[event_type] = [handler]
    return all_event_handlers


_all_event_handlers: dict[EventType, list[EventHandler]] = _build_event_handler_list(
    account.register_event_types(),
    account_token_rotation.register_event_types(),
    computed_usage.register_event_types(),
    deletion.register_event_types(),
    teams.register_event_types(),
    importer.register_event_types(),
    post.register_event_types(),
    subscription.register_event_types(),
    tags.register_event_types(),
)

_next_runtime_handlers: dict[EventType, NextEventTimeHandler] = {}


@tracer.capture_lambda_handler
@with_lambda_profiler("EventRunner")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]
    failures: list[str] = []

    for record in records:
        try:
            failure = _handle_event(record)
        except Exception as e:
            # The DLQ is only ever used for unhandled exceptions in EventRunner and lambda timeouts,
            # otherwise an event's retry logic governs itself
            logger.exception("Completely unhandled exception")
            send_alarm(f"Unhandled exception in event runner: {e}")
            failures.append(record["messageId"])
        else:
            if failure is not None:
                failures.append(failure)

    return generate_batch_item_failures(failures)


def _handle_event(event: SqsMessage):
    body: RawEvents = json.loads(event["body"])

    logger.info("Running %s event", body["event_type"])

    try:
        handlers = _all_event_handlers[body["event_type"]]
    except KeyError:
        logger.error(
            'Handler(s) cannot be found for payload type "%s". This may be due to an oversight or an internal error in the dynamic dispatch.',
            body["event_type"],
        )
        send_alarm(
            f'Could not find handlers for event type "{body["event_type"]}"; this is probably an oversight'
        )
        return

    # This ensures that the scheduled event wasn't deleted in-between enqueuing the event and running it.
    if (scheduled_event := is_recurring_scheduled_event(body)) or (
        scheduled_event := is_scheduled_event(body)
    ):
        lock_succeeded = _runner_context.event_manager.lock_scheduled_event(
            scheduled_event
        )
        if not lock_succeeded:
            logger.warning(
                "Scheduled event was deleted before running: %s",
                event,
            )
            return

    if scheduled_event := is_recurring_scheduled_event(body):
        try:
            next_time_handler = _next_runtime_handlers[scheduled_event["event_type"]]
        except KeyError:
            logger.error(
                'Could not find a next runtime handler for event type "%s"; this is probably an oversight',
                scheduled_event["event_type"],
            )
            send_alarm(
                f'Could not find a next runtime handler for event type "{scheduled_event["event_type"]}"; this is probably an oversight'
            )
        else:
            run_recurring_scheduled_event(
                _runner_context,
                scheduled_event,
                handlers,
                next_time_handler,
                use_metrics,
            )
    elif scheduled_event := is_scheduled_event(body):
        run_scheduled_event(_runner_context, scheduled_event, handlers, use_metrics)
    elif one_time_event := is_one_time_event(body):
        run_one_time_event(_runner_context, one_time_event, handlers, use_metrics)
