import logging
from typing import Any

from shared.routing import CaseInsensitiveStringMapping
from shared.types import LambdaApiGatewayEvent
from shared.util import get_application_stage_name, require

STAGE = get_application_stage_name()
_ORIGIN_VERIFY_TOKEN = require("ORIGIN_VERIFY_TOKEN")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    headers = CaseInsensitiveStringMapping(event["headers"])

    logger.debug("Headers: %s", headers)

    if not (origin_verify_token := headers.get("x-origin-verify")):
        return {"isAuthorized": False}

    return {"isAuthorized": origin_verify_token == _ORIGIN_VERIFY_TOKEN}
