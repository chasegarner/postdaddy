import base64
import logging
import os
from typing import Any, NotRequired, TypedDict, cast

from authenticator.model import LinkageRequest
from shared.cognito import HighLevelCognitoClient
from shared.config import ConfigGetter, get_access_checker
from shared.environment import require
from shared.sqs import SqsAdapter


class _CognitoPreSignUpRequest(TypedDict):
    userAttributes: dict[str, str]
    validationData: NotRequired[dict[str, str]]
    clientMetadata: NotRequired[dict[str, str]]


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
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_APP_CONFIG_BUCKET = require("APP_CONFIG_BUCKET")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_EXTERNAL_PROVIDER_TRIGGER_SOURCE = "PreSignUp_ExternalProvider"


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_sqs_queue = SqsAdapter(_LINKAGE_QUEUE_URL)
_get_app_config = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config


def handler(event: CognitoPreSignUpEvent, _context: Any):
    try:
        return _handler(event)
    except KnownError as e:
        raise Exception(e.reason)  # noqa: TRY002
    except:
        logger.exception("Error in pre-signup handler")
        raise


def _handler(event: CognitoPreSignUpEvent):
    user_pool_id = event["userPoolId"]
    user_email = event["request"]["userAttributes"].get("email")
    username = event["userName"]

    if not user_email:
        logger.error(
            "Somehow an email address was not provided for a new user, see full event: %s",
            event,
        )
        error_message = "Email attribute not provided for new user"
        raise KnownError(error_message)

    checker = get_access_checker(_get_app_config(), _STAGE)
    if not checker.is_allowed(user_email):
        error_message = "User is not allowed to use PostDaddy. For more information, contact support."
        raise KnownError(error_message)

    if event["triggerSource"] == _EXTERNAL_PROVIDER_TRIGGER_SOURCE:
        client = HighLevelCognitoClient(
            pool_id=user_pool_id,
        )
        if not client.get_user_with_email_address(user_email):
            return _start_proxy_sign_up(user_pool_id, user_email, username)
        else:
            client.link_social_account(user_email, username)
            event["response"]["autoVerifyEmail"] = True

    event["response"]["autoConfirmUser"] = True

    return event


def _start_proxy_sign_up(user_pool_id: str, email_address: str, username: str):
    token = base64.b64encode(username.encode("ascii")).decode("ascii")
    linkage_request: LinkageRequest = {
        "user_pool_id": user_pool_id,
        "email_address": email_address,
        "federated_username": username,
        "token": token,
    }
    payload = cast(dict[str, Any], linkage_request)
    _sqs_queue.enqueue(payload, deduplication_id=username)
    error_message = f"BT {token} ET"
    raise KnownError(error_message)


class KnownError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
