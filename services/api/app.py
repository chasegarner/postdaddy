# ruff: noqa: F401

import logging

from aws_lambda_powertools import Tracer
from codeguru_profiler_agent import with_lambda_profiler  # type: ignore

from shared.environment import get_application_stage_name
from shared.types import LambdaApiGatewayEvent, LambdaContext

from . import routes  # type: ignore
from .router import router

if get_application_stage_name() == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

logging.getLogger("aws_embedded_metrics").setLevel(logging.WARNING)
logging.getLogger("aws_xray_sdk").setLevel(logging.ERROR)
logging.getLogger("botocore.credentials").setLevel(logging.WARNING)
logging.getLogger("codeguru_profiler_agent").setLevel(logging.WARNING)

tracer = Tracer(service="MainApiService")


@tracer.capture_lambda_handler  # type: ignore
@with_lambda_profiler("MainApi")
def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise
