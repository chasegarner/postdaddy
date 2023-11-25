import json
import logging
from typing import Any

from shared.environment import get_application_stage_name, require
from shared.routing import CaseInsensitiveStringMapping
from shared.secret import get_secret
from shared.simple_hmac import validate_hmac
from shared.types import LambdaApiGatewayEvent

STAGE = get_application_stage_name()
APP_SECRET_KEY_NAME = require("APP_SECRET_KEY_NAME")
_ORIGIN_VERIFY_TOKEN = require("ORIGIN_VERIFY_TOKEN")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_secret_key = get_secret(APP_SECRET_KEY_NAME)["key"]

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    headers = CaseInsensitiveStringMapping(event["headers"])

    logger.debug("Headers: %s", headers)

    if not (origin_verify_token := headers.get("x-origin-verify")):
        return {"isAuthorized": False}

    if origin_verify_token != _ORIGIN_VERIFY_TOKEN:
        return {"isAuthorized": False}

    raw_params = json.dumps(event["queryStringParameters"])

    logger.debug("Params: %s", raw_params)

    if not (supplied_hmac := headers.get("Authorization")):
        logger.info("Authorization header not found; payload: %s", raw_params)
        return {"isAuthorized": False}

    # Query parameters are used instead of a message body here since custom lambda authorizer requests omit the body
    is_valid = validate_hmac(_secret_key, raw_params, supplied_hmac)

    return {"isAuthorized": is_valid}
