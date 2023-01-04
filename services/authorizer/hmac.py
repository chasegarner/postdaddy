import hashlib
import hmac
import json
import logging
from typing import Any

from shared.routing import CaseInsensitiveStringMapping
from shared.secret import get_secret
from shared.types import LambdaApiGatewayEvent
from shared.util import require


STAGE = require("STAGE")
APP_SECRET_KEY_NAME = require("APP_SECRET_KEY_NAME")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_secret_key = get_secret(APP_SECRET_KEY_NAME)["key"]

logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    raw_params = json.dumps(event["queryStringParameters"])
    headers = CaseInsensitiveStringMapping(event["headers"])

    logger.debug("Params: %s", raw_params)
    logger.debug("Headers: %s", headers)

    if not (supplied_hmac := headers.get("Authorization")):
        logger.info("Authorization header not found; payload: %s", raw_params)
        return {"isAuthorized": False}

    # Query parameters are used instead of a message body here since custom lambda authorizer requests omit the body
    is_valid = validate_hmac(_secret_key, raw_params, supplied_hmac)

    return {"isAuthorized": is_valid}


def validate_hmac(secret_key: str, message: str, supplied_hmac: str):
    computed_hmac = _generate_hmac(secret_key, message)
    logger.debug("Supplied HMAC is %s", supplied_hmac)
    logger.debug("Computed HMAC is %s", computed_hmac)
    return computed_hmac == supplied_hmac


def _generate_hmac(secret_key: str, message: str):
    return hmac.new(
        secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256
    ).hexdigest()
