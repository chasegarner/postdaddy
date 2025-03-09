from dataclasses import dataclass
import logging
from typing import Final

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent
from shared.aws.sqs import SqsAdapter
from shared.aws.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.deletion import (
    DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME,
    ContentDeleter,
    DeleteAllScheduledPostsMessage,
)
from shared.environment import require
from shared.principal import SimplePrincipal
from shared.scheduling.scheduler import PostScheduler

_EVENT_TYPE_ATTRIBUTE_NAME: Final = "event"

_POST_TABLE_NAME: Final = require("POST_TABLE_NAME")
_POST_TABLE_INDEX_NAME: Final = require("POST_TABLE_INDEX_NAME")
_OPERATION_LOCK_TABLE_NAME: Final = require("OPERATION_LOCK_TABLE_NAME")
_CLEANUP_QUEUE_URL: Final = require("CLEANUP_QUEUE_URL")

logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)
tracer: Final = Tracer(service="CleanupService")


@dataclass(frozen=True)
class _CleanupContext:
    deleter: ContentDeleter
    scheduler: PostScheduler


def _resolve_route(message: Message):
    try:
        target: str = message.json_body[_EVENT_TYPE_ATTRIBUTE_NAME]
    except KeyError:
        logger.info("Could not find target in message payload")
        return None

    resolved_path = f"/{target}"

    tracer.put_annotation("operation", f"{resolved_path}")

    return resolved_path


route_resolver: Final = StringDictionaryRouteResolver(_resolve_route)
router: Final = SqsRouter(route_resolver)
_context: Final = _CleanupContext(
    ContentDeleter(
        DynamoAdapter(_OPERATION_LOCK_TABLE_NAME), SqsAdapter(_CLEANUP_QUEUE_URL)
    ),
    PostScheduler(DynamoAdapter(_POST_TABLE_NAME), _POST_TABLE_INDEX_NAME),
)


@tracer.capture_lambda_handler
@with_lambda_profiler("CleanupService")
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    return router.run(event)


@router.route(f"/{DELETE_ALL_SCHEDULED_REDDIT_POSTS_OPERATION_NAME}")
def delete_posts_user_requested(message: Message):
    typed_message = message.get_body_as(DeleteAllScheduledPostsMessage)

    if not typed_message:
        logger.error(
            "Message doesn't match the expected body format: %s", message.json_body
        )
        return False

    principal = SimplePrincipal(typed_message["entity_id"], typed_message["context_id"])

    _context.scheduler.delete_all_scheduled_posts(
        principal, typed_message["created_before"]
    )

    _context.deleter.complete_delete_all_scheduled_reddit_posts_event(
        principal.entity_id, principal.context_id
    )

    return True
