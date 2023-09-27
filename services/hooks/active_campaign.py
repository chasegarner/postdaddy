import logging
from typing import Literal, TypedDict

from aws_lambda_powertools import Tracer

from shared.config import RootConfig, get_main_configuration
from shared.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require

if require("STAGE") == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
tracer = Tracer(service="UcHookService")


class _UnsubscriptionHook(TypedDict):
    url: str
    type: Literal["unsubscribe"]
    date_time: str
    initiated_by: str


_STAGE = require("STAGE")


_app_config: RootConfig = get_main_configuration()


def _validate_hook(message: Message):
    return True


def _resolve_route(message: Message):
    try:
        target: str = message.get_attribute("Path")
    except KeyError:
        logger.info("Could not find webhook event type in message payload")
        return None

    resolved_path = f"/{target.removeprefix('/ac/')}"

    logger.info("Resolved route path is %s", resolved_path)

    tracer.put_annotation("operation", f"{resolved_path}")

    return resolved_path


route_resolver = StringDictionaryRouteResolver(_resolve_route)
router = SqsRouter(route_resolver, validator=_validate_hook)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    global _app_config  # noqa: PLW0603
    _app_config = get_main_configuration()
    return router.run(event)


@router.route("/unsubscribe")
def synchronize_unsubscribe_user(message: Message):
    logger.error("Unsubscribe message is %s", message.json_body)
    return True


@router.route("/bounce")
def record_bounce(message: Message):
    logger.error("Bounce message is %s", message.json_body)
    return True
