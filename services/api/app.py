import logging

from . import routes  # type: ignore
from .router import router
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.util import require


if require("STAGE") == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise
