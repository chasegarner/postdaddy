import logging
import os
from typing import Any, TypedDict

from authenticator.client import HighLevelCognitoClient
from shared.config import get_access_checker


class _CognitoPreSignUpRequestBase(TypedDict, total=False):
    validationData: dict[str, str]
    clientMetadata: dict[str, str]


class _CognitoPreSignUpRequest(_CognitoPreSignUpRequestBase):
    userAttributes: dict[str, str]


class _CognitoPreSignUpResponse(TypedDict, total=False):
    autoConfirmUser: bool
    autoVerifyEmail: bool
    autoVerifyPhone: bool


class _CallerContext(TypedDict):
    awsSdkVersion: str
    clientId: str


class CognitoPreSignUpEvent(TypedDict):
    version: str
    triggerSource: str
    region: str
    userPoolId: str
    userName: str
    callerContext: _CallerContext
    request: _CognitoPreSignUpRequest
    response: _CognitoPreSignUpResponse


_STAGE = os.environ.get("STAGE", "prod")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_EXTERNAL_PROVIDER_TRIGGER_SOURCE = "PreSignUp_ExternalProvider"


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


def handler(event: CognitoPreSignUpEvent, _context: Any):
    user_email = event["request"]["userAttributes"].get("email")

    if not user_email:
        logger.error(
            "Somehow an email address was not provided for a new user, see full event: %s",
            event,
        )
        raise Exception("Email attribute not provided for new user")

    checker = get_access_checker(_STAGE)
    if not checker.is_allowed(user_email):
        raise Exception(
            "User is not allowed to use PostDaddy. For more information, contact support."
        )

    client = HighLevelCognitoClient(
        pool_id=event["userPoolId"], client_id="", client_secret="", cognito_domain=""
    )

    if event["triggerSource"] == _EXTERNAL_PROVIDER_TRIGGER_SOURCE:
        client.link_social_account(user_email, event["userName"])
        event["response"]["autoVerifyEmail"] = True

    event["response"]["autoConfirmUser"] = True

    return event
