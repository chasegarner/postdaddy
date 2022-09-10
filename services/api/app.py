import logging

from . import routes  # type: ignore
from .router import router
from shared.types import LambdaApiGatewayEvent, LambdaContext


logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise
