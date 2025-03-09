import json
import logging
from typing import Any, Final, cast

import jwt
from jwt import exceptions as jwt_exceptions

from shared.aws.lambda_types import LambdaApiGatewayEvent
from shared.aws.secret import get_secret
from shared.environment import get_application_stage_name, require
from shared.routing import CaseInsensitiveStringMapping, load_cookies
from shared.simple_hmac import validate_hmac

from .key_fetch import UnknownKeyError, get_known_key

STAGE: Final = get_application_stage_name()

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

REGION: Final = require("REGION")
USER_POOL_ID: Final = require("USER_POOL_ID")
APP_SECRET_KEY_NAME: Final = require("APP_SECRET_KEY_NAME")
ISSUER: Final = f"https://cognito-idp.{REGION}.amazonaws.com/{USER_POOL_ID}"
DEBUG: Final = STAGE != "prod"
_ORIGIN_VERIFY_TOKEN: Final = require("ORIGIN_VERIFY_TOKEN")

logger: Final = logging.getLogger(__name__)
_secret_key: Final = get_secret(APP_SECRET_KEY_NAME)["key"]


def handler(event: LambdaApiGatewayEvent, _context: Any):
    headers = CaseInsensitiveStringMapping(event["headers"])

    if not (origin_verify_token := headers.get("x-origin-verify")):
        return {"isAuthorized": False}

    if origin_verify_token != _ORIGIN_VERIFY_TOKEN:
        return {"isAuthorized": False}

    cookies = load_cookies(event.get("cookies", []), headers, is_dev_stage=DEBUG)

    if not (token := cookies.get("auth")):
        return {"isAuthorized": False}

    if not (anti_csrf := headers.get("x-csrf")):
        return {"isAuthorized": False}

    valid_jwt = validate_jwt(token)
    valid_csrf = validate_hmac(_secret_key, token, anti_csrf)

    return {"isAuthorized": valid_jwt and valid_csrf}


def validate_jwt(raw_token: str):
    try:
        key_id: str = jwt.get_unverified_header(raw_token)["kid"]
    except jwt_exceptions.InvalidTokenError:
        logger.exception("Invalid token detected while reading the header")
        return False
    except Exception:
        logger.exception("An internal error occurred while reading the JWT header")
        raise

    try:
        matching_key = get_known_key(key_id, REGION, USER_POOL_ID)
    except UnknownKeyError as e:
        logger.error('Key ID "%s" is not a known JWT key', e.requested_key_id)
        return False

    public_key = cast(str, jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(matching_key)))  # type: ignore
    try:
        token: dict[str, Any] = jwt.decode(
            raw_token,
            public_key,
            issuer=ISSUER,
            algorithms=["RS256"],
        )
    except jwt_exceptions.InvalidTokenError:
        logger.exception("Invalid token detected while decoding the token")
        return False
    except jwt_exceptions.PyJWKError:
        # TODO: Metric here
        logger.exception("Failed to decode the token due to an internal error")
        raise

    if token["token_use"] != "access":  # noqa: S105
        logger.warning("Token is not configured for access")
        return False

    return True
