from collections.abc import Callable
from datetime import timedelta
import json
import logging
from typing import Any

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
from shared.alerts import send_alarm
from shared.config import get_app_config
from shared.content.uc_types import UcKeys
from shared.dynamo import DynamoAdapter
from shared.emails import EmailSender
from shared.event_manager import EventManager
from shared.events.context import RunnerContext
from shared.events.model import (
    EventResult,
    EventType,
    RawEvent,
    RawEvents,
    RawScheduledEvent,
    generate_batch_item_failures,
)
from shared.lemonsqueezy.ls import LemonsqueezyKeys
from shared.marketing import ActiveCampaignSecret
from shared.metrics import MetricConstants, Timer, use_metrics
from shared.reddit.client import RedditSecret
from shared.secret import get_optional_typed_secret, get_secret, get_typed_secret
from shared.sqs import SqsAdapter
from shared.thirdparty.redgifs.authorizer import RedgifsSecret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import get_iso_time_string, require

EventHandler = Callable[[RunnerContext, str, Any], bool]
NextEventTimeHandler = Callable[
    [RunnerContext, RawScheduledEvent, bool, bool | None], timedelta
]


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
                if scheduled_event := _is_scheduled_event(body):
                    _run_scheduled_event(_runner_context, scheduled_event, handler)
                else:
                    _run_event(_runner_context, body, handler)
            except Exception as e:
                logger.exception("Completely unhandled exception")
                send_alarm(f"Unhandled exception in event runner: {e}")
                failures.append(record["messageId"])

    return generate_batch_item_failures(failures)


def _is_scheduled_event(event: RawEvents) -> RawScheduledEvent | None:
    if "sort_key" in event:
        return event
    return None


def _run_event(context: RunnerContext, event: RawEvent, handler: EventHandler):
    with use_metrics() as metrics:
        metrics.put_dimensions(
            {MetricConstants.OPERATION: "RunEvent", "EventType": event["event_type"]}
        )
        metrics.set_property(MetricConstants.PRINCIPAL_ID, event["principal_id"])
        metrics.set_property("TraceUuid", event["uuid"])
        metrics.set_property(MetricConstants.METHOD_NAME, handler.__name__)
        metrics.put_metric(MetricConstants.COUNT, 1)

        start_time = get_iso_time_string()

        try:
            with Timer() as timer:
                success = handler(context, event["principal_id"], event["payload"])
        except Exception as e:
            metrics.put_metric("UnhandledFailure", 1)
            metrics.set_property("ExceptionType", e.__class__.__name__)
            raise
        else:
            metrics.put_metric(
                MetricConstants.DURATION,
                timer.elapsed_time_in_milliseconds,
                MetricConstants.MILLISECONDS,
            )
            end_time = get_iso_time_string()
            if success:
                metrics.put_metric(MetricConstants.SUCCESS, 1)
            else:
                metrics.put_metric(MetricConstants.FAILURE, 1)

        return EventResult(
            success,
            start_time=start_time,
            end_time=end_time,
            runtime=timer.elapsed_time_in_milliseconds,
        )


# We never want to use the DLQ for scheduled events because they have their own retry mechanism
def _run_scheduled_event(
    context: RunnerContext, event: RawScheduledEvent, handler: EventHandler
):
    lock_succeeded = context.event_manager.lock_scheduled_event(event)
    if not lock_succeeded:
        logger.warning(
            "Scheduled event was updated or deleted before running: %s", event
        )
        return

    failure_exception = None
    result: EventResult | None = None

    if event["disabled"]:
        event_ran = False
        context.event_manager.mark_event_as_skipped(event)
    else:
        event_ran = True
        try:
            result = _run_event(context, event, handler)
        except Exception as e:
            logger.exception("Failed to run event with body: %s", event)
            result = EventResult(False, start_time="", end_time="", runtime=0)
            failure_exception = e

        if result.success:
            context.event_manager.mark_event_as_succeeded(event, result)
        else:
            context.event_manager.mark_event_as_failed(
                event, result, exception=failure_exception
            )

    event_failed = result is not None and not result.success
    event_is_retryable = event["retry_data"] is not None

    if event_failed and event_is_retryable:
        context.event_manager.retry_event(event, timedelta(minutes=1))
    elif event_failed and not event_is_retryable:
        logger.error(
            "A scheduled event failed to complete, and it's not retryable: %s", event
        )
        send_alarm(
            f"A scheduled event failed to complete, and it's not retryable: {event}"
        )
    elif not event_failed and event["recurring"]:
        try:
            next_time_handler = _next_runtime_handlers[event["event_type"]]
        except KeyError:
            logger.error(
                'Could not find a next runtime handler for event type "%s"; this is probably an oversight',
                event["event_type"],
            )
            send_alarm(
                f"Could not find a next runtime handler for event type \"{event['event_type']}\"; this is probably an oversight"
            )
            next_event_delta = None
        else:
            next_event_delta = next_time_handler(
                context, event, event_ran, result.success if result else None
            )
        if next_event_delta:
            context.event_manager.schedule_next_event(event, next_event_delta)
