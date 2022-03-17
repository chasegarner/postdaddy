import json
import logging
from typing import Any

import jwt
from jwt import exceptions as jwt_exceptions

from .key_fetch import fetch_known_keys
from shared.routing import load_cookies
from shared.types import LambdaApiGatewayEvent
from shared.util import require


REGION = require("REGION")
USER_POOL_ID = require("USER_POOL_ID")
KNOWN_KEYS = fetch_known_keys(REGION, USER_POOL_ID)
ISSUER = f"https://cognito-idp.{REGION}.amazonaws.com/{USER_POOL_ID}"
DEBUG = require("STAGE") == "beta"

logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    cookies = load_cookies(event.get("cookies", []), event["headers"], DEBUG)

    if not (token := cookies.get("auth")):
        return {"isAuthorized": False}

    valid_jwt = validate_jwt(token)

    subscription_not_required = event.get("routeKey") == "$default"
    valid_subscription = True or subscription_not_required or validate_subscription("")

    logger.warning(
        "Is valid JWT: %r; Is valid subscription %r", valid_jwt, valid_subscription
    )

    return {"isAuthorized": valid_jwt and valid_subscription}


def validate_jwt(token: str):
    try:
        matching_key = KNOWN_KEYS[jwt.get_unverified_header(token)["kid"]]
    except jwt_exceptions.InvalidTokenError:
        logger.exception("Invalid token detected while reading the header")
        return False
    except Exception:
        logger.exception("An internal error occurred while reading the JWT header")
        raise

    public_key = jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(matching_key))
    try:
        token = jwt.decode(
            token,
            public_key,
            issuer=ISSUER,
            algorithms=["RS256"],
        )
    except jwt_exceptions.InvalidTokenError:
        logger.exception("Invalid token detected while decoding the token")
        return False
    except jwt_exceptions.PyJWKError as e:
        # TODO: Metric here
        logger.exception("Failed to decode the token due to an internal error")
        raise

    if token["token_use"] != "access":
        logger.warning("Token is not configured for access")
        return False

    return True


def validate_subscription(subscription_id: str):
    if subscription_id == "unlimited":
        return True
