import logging
import os
from typing import Any, TypedDict

from authenticator.client import HighLevelCognitoClient


class _CognitoPreSignUpRequestBase(TypedDict, total=False):
    clientMetadata: dict[str, str]


class _CognitoPreSignUpRequest(_CognitoPreSignUpRequestBase):
    userAttributes: dict[str, str]
    newDeviceUsed: bool


class _CognitoPreSignUpResponse(TypedDict, total=False):
    pass


class _CallerContext(TypedDict):
    awsSdkVersion: str
    clientId: str


class CognitoPostAuthenticationEvent(TypedDict):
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


def handler(event: CognitoPostAuthenticationEvent, _context: Any):
    user_pool_id = event["userPoolId"]
    username = event["userName"]

    try:
        is_federated_user = (
            event["request"]["userAttributes"]["cognito:user_status"]
            == "EXTERNAL_PROVIDER"
        )
    except KeyError:
        is_federated_user = False

    if is_federated_user:
        client = HighLevelCognitoClient(user_pool_id, "", "", "")
        client.force_verify_email(username)

    return event
