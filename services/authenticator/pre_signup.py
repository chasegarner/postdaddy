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

    client = HighLevelCognitoClient(
        pool_id=event["userPoolId"], client_id="", client_secret="", cognito_domain=""
    )

    user = client.get_user_with_email_address(user_email)

    if user:
        login_type = client.get_user_login_type(user)
        if login_type == "native":
            logger.info(
                "User [%s] attempted a federated login, but was already registered with a password",
                user_email,
            )
            raise Exception(
                f'User {user_email} is already registered with an email address. Please sign in with a username and password. If you forgot your password, select "Forgot password" to reset it.'
            )
        logger.info(
            "User [%s] attempted to sign up with an email address, but was already registered via federated login",
            user_email,
        )
        raise Exception(
            f"User {user_email} has previously signed in with {login_type}. Please sign in with {login_type}. If you can't sign in with {login_type}, contact support for assistance."
        )

    checker = get_access_checker(_STAGE)
    if not checker.is_allowed(user_email):
        raise Exception(
            "User is not allowed to use PostDaddy. For more information, contact support."
        )

    if event["request"]["userAttributes"].get("identities"):
        event["response"]["autoVerifyEmail"] = True

    return event
