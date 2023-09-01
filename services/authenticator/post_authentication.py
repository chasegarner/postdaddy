import logging
import os
from typing import Any, NotRequired, TypedDict

from authenticator.client import HighLevelCognitoClient
from shared.dynamo import DynamoAdapter
from shared.user import UserManager
from shared.util import require


class _CognitoPreSignUpRequest(TypedDict):
    userAttributes: dict[str, str]
    newDeviceUsed: bool
    clientMetadata: NotRequired[dict[str, str]]


class _CognitoPreSignUpResponse(TypedDict):
    autoVerifyEmail: NotRequired[bool]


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
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

# _user_manager = UserManager(DynamoAdapter(_USERS_TABLE_NAME))


def handler(event: CognitoPostAuthenticationEvent, _context: Any):
    # user_pool_id = event["userPoolId"]
    # username = event["userName"]

    logger.error("Event: %s", event)

    try:
        is_federated_user = (
            event["request"]["userAttributes"].get("identities", None) is not None
        )
    except KeyError:
        is_federated_user = False

    if is_federated_user:
        event["response"]["autoVerifyEmail"] = True
        # client = HighLevelCognitoClient(user_pool_id, "", "", "", _user_manager)
        # client.force_verify_email(username)

    return event
