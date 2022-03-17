import json
import logging
from typing import Any

import jwt
from jwt import exceptions as jwt_exceptions

from shared.routing import load_cookies
from shared.types import LambdaApiGatewayEvent
from shared.util import require


# https://cognito-idp.<region>.amazonaws.com/<userPoolId>/.well-known/jwks.json
# (eg: https://cognito-idp.us-west-2.amazonaws.com/us-west-2_hMOSX2luv/.well-known/jwks.json)
KNOWN_KEYS = {
    "qL/IWbT+T4QiNPyaDhfCju11Msi0Ts2VNf5++defO34=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "qL/IWbT+T4QiNPyaDhfCju11Msi0Ts2VNf5++defO34=",
        "kty": "RSA",
        "n": "pJjxBilDFDn6TM2vGKBhkAf33Ja0Y_CnVMnpbv7cYnOxs_d_d6Wd8MvvWcO-RG6UAX3EU_1S-Q4E3jyiQ96D1B6WZNDIDalskTtTJfCos1rBoUdYFs7qzecJaqxXHwySahTQsKwYopHKxJrEl99gJW_DVM76IylwQ00Nx4o5KZ79t2wqMqBio5OzubdPvfq5rZqtlguzDjg_zPgtCxGGaLHwLD3Ap2Dk_hiGXSQpacefQmuommX-RL2P_oXxh2E9LtjdUNW0UkekoJy4buEtPVFTymZEsSAByveV6R-BdVGCFD6YhOz_PiP8CC0VnobZxNC9edALdlkFZPoH3PaAFw",
        "use": "sig",
    },
    "S3ONNdsN6SR48a/o9uDmDQuYdX8UoS3kZhpZWS/lhl0=": {
        "alg": "RS256",
        "e": "AQAB",
        "kid": "S3ONNdsN6SR48a/o9uDmDQuYdX8UoS3kZhpZWS/lhl0=",
        "kty": "RSA",
        "n": "vnEPi6CqdiFcfQyciyj2aqXmBw13IUdHkB0LsuK9wXVGEvGzS1_RwLCeS482T628SQvXQedSKh9PwT1k-vMVAm9CGU-7udqMdmkAlyO-6sOEBUeQmn7W8zeB-AE8Zw4iGtFjy_SmDZUO1Ies1v2dR0U2hl7JkTBPnfayypn3AU8oggtrbzOsk6jT6Bs9EU-UBxw7rA8x8nYDEg7ghb_MjFPkPlv9_uzhtxI3M5kMJAyIoS2ISawhM_LxdUsQC20dHB-oFLmFQm3OlFc8wg5uEz6iuw14sukoCdMBZ0X_fBAVMD3Q7ORnML4njzYVjvzxYp3JK10UUCZCprZsf-gp-w",
        "use": "sig",
    },
}
ISSUER = "https://cognito-idp.us-west-2.amazonaws.com/us-west-2_hMOSX2luv"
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
