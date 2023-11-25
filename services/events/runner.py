import json
import logging

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler  # type: ignore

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
    run_event,
    run_recurring_scheduled_event,
    run_scheduled_event,
)
from shared.alerts import send_alarm
from shared.config import get_app_config
from shared.content.uc_types import UcKeys
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.environment import require
from shared.event_manager import (
    EventManager,
    is_recurring_scheduled_event,
    is_scheduled_event,
)
from shared.events.context import EventHandler, NextEventTimeHandler, RunnerContext
from shared.events.model import EventType, RawEvents, generate_batch_item_failures
from shared.lemonsqueezy.ls import LemonsqueezyKeys
from shared.marketing import ActiveCampaignSecret
from shared.metrics import use_metrics
from shared.reddit.client import RedditSecret
from shared.secret import get_optional_typed_secret, get_secret, get_typed_secret
from shared.sqs import SqsAdapter
from shared.thirdparty.redgifs.authorizer import RedgifsSecret
from shared.types import LambdaContext, LambdaSqsEvent

_REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
_REDGIFS_SECRET_NAME = require("REDGIFS_SECRET_NAME")
_ACTIVE_CAMPAIGN_SECRET_NAME = require("ACTIVE_CAMPAIGN_SECRET_NAME")
_LEMONSQUEEZY_SECRET_NAME = require("LEMONSQUEEZY_SECRET_NAME")
_DOMAIN_NAME = require("DOMAIN_NAME")
_BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
_SOCIAL_ACCOUNTS_TABLE_NAME = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_POST_TABLE_NAME = require("POST_TABLE_NAME")
_POST_TABLE_INDEX_NAME = require("POST_TABLE_INDEX_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_TEAM_TABLE_NAME = require("TEAM_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")
_ALARM_TOPIC_ARN = require("ALARM_TOPIC_ARN")
_IMPORT_REDDIT_POST_TABLE_NAME = require("IMPORT_REDDIT_POST_TABLE_NAME")
_UC_SECRET_NAME = require("UC_SECRET_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
_SUBREDDIT_MANAGER_TABLE_NAME = require("SUBREDDIT_MANAGER_TABLE_NAME")
_FILTER_TRACKER_TABLE_NAME = require("FILTER_TRACKER_TABLE_NAME")
_USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
_CUSTOMER_ANALYTICS_TABLE_NAME = require("CUSTOMER_ANALYTICS_TABLE_NAME")
_MAXMIND_SECRET_NAME = require("MAXMIND_SECRET_NAME")

_lemonsqueezy_secret = get_typed_secret(_LEMONSQUEEZY_SECRET_NAME, LemonsqueezyKeys)
_reddit_secret = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_redgifs_secret = get_typed_secret(_REDGIFS_SECRET_NAME, RedgifsSecret)
_active_campaign_secret = get_optional_typed_secret(
    _ACTIVE_CAMPAIGN_SECRET_NAME, ActiveCampaignSecret
)
_ip_resolver_secret = get_secret(_MAXMIND_SECRET_NAME)


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
tracer = Tracer(service="EventRunnerService")


_runner_context = RunnerContext(
    reddit_secret=_reddit_secret,
    redgifs_secret=_redgifs_secret,
    active_campaign_secret=_active_campaign_secret,
    lemonsqueezy_secret=_lemonsqueezy_secret,
    social_accounts_adapter=DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME),
    post_table_name=_POST_TABLE_NAME,
    post_table_index_name=_POST_TABLE_INDEX_NAME,
    team_table_name=_TEAM_TABLE_NAME,
    users_table_name=_USERS_TABLE_NAME,
    email_sender=EmailSender(_DOMAIN_NAME),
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
    config_getter=get_app_config,
    user_pool_id=_USER_POOL_ID,
    customer_analytics_table_name=_CUSTOMER_ANALYTICS_TABLE_NAME,
    maxmind_secret=_ip_resolver_secret,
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


@tracer.capture_lambda_handler  # type: ignore
@with_lambda_profiler("EventRunner")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body: RawEvents = json.loads(record["body"])

        logger.info("Running %s event", body["event_type"])

        try:
            handlers = _all_event_handlers[body["event_type"]]
        except KeyError:
            logger.error(
                'Handler(s) cannot be found for payload type "%s". This may be due to an oversight or an internal error in the dynamic dispatch.',
                body["event_type"],
            )
            # TODO: This should be a metric rather than a failure
            failures.append(record["messageId"])
            continue

        # TODO: Originally, this had been designed for a single hander per event type. However, this doesn't work for a dynamic
        # router. This should be redesigned so that each handler is attempted once before raising an exception. Each
        # event handler should be idempotent so that if there is a partial failure (eg: one of three operations fails),
        # re-running previously run events doesn't break application behavior (eg: the two previously successful events
        # don't [meaningfully] run again).
        for handler in handlers:
            try:
                with use_metrics() as metrics:
                    if scheduled_event := is_recurring_scheduled_event(body):
                        # Note: We never want to use the DLQ for scheduled events because they have their own retry mechanism
                        try:
                            next_time_handler = _next_runtime_handlers[
                                scheduled_event["event_type"]
                            ]
                        except KeyError:
                            logger.error(
                                'Could not find a next runtime handler for event type "%s"; this is probably an oversight',
                                scheduled_event["event_type"],
                            )
                            send_alarm(
                                f"Could not find a next runtime handler for event type \"{scheduled_event['event_type']}\"; this is probably an oversight"
                            )
                        else:
                            # This ensures that the scheduled event wasn't deleted in-between enqueuing the event
                            # and running it.
                            lock_succeeded = (
                                _runner_context.event_manager.lock_scheduled_event(
                                    scheduled_event
                                )
                            )
                            if not lock_succeeded:
                                logger.warning(
                                    "Scheduled event was deleted before running: %s",
                                    event,
                                )
                                continue
                            run_recurring_scheduled_event(
                                _runner_context,
                                scheduled_event,
                                handler,
                                next_time_handler,
                                metrics,
                            )
                    elif scheduled_event := is_scheduled_event(body):
                        run_scheduled_event(
                            _runner_context, scheduled_event, handler, metrics
                        )
                    else:
                        run_event(_runner_context, body, handler, metrics)
            except Exception as e:
                logger.exception("Completely unhandled exception")
                send_alarm(f"Unhandled exception in event runner: {e}")
                failures.append(record["messageId"])

    return generate_batch_item_failures(failures)
