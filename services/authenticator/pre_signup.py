import logging
import os
from typing import Any, TypedDict, cast
import uuid

from authenticator.model import LinkageRequest
from shared.config import get_access_checker
from shared.sqs import SqsAdapter
from shared.util import require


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
_LINKAGE_QUEUE_URL = require("LINKAGE_QUEUE_URL")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_EXTERNAL_PROVIDER_TRIGGER_SOURCE = "PreSignUp_ExternalProvider"


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_sqs_queue = SqsAdapter(_LINKAGE_QUEUE_URL)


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

    if event["triggerSource"] == _EXTERNAL_PROVIDER_TRIGGER_SOURCE:
        token = str(uuid.uuid4())
        linkage_request: LinkageRequest = {
            "user_pool_id": event["userPoolId"],
            "email_address": user_email,
            "federated_username": event["userName"],
            "token": token,
        }
        payload = cast(dict[str, Any], linkage_request)
        _sqs_queue.enqueue(payload)
        event["response"]["autoVerifyEmail"] = True

    event["response"]["autoConfirmUser"] = False

    return event
