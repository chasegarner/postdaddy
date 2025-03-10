import base64
import logging
import os
from typing import TYPE_CHECKING, Any, Final, NotRequired, ReadOnly, TypedDict, cast

from shared.aws.cognito import HighLevelCognitoClient
from shared.aws.sqs import SqsAdapter
from shared.config import ConfigGetter, get_access_checker
from shared.environment import require
from shared.metrics import MetricConstants, use_metrics

if TYPE_CHECKING:
    from authenticator.model import LinkageRequest


class _CognitoPreSignUpRequest(TypedDict):
    userAttributes: ReadOnly[dict[str, str]]
    validationData: ReadOnly[NotRequired[dict[str, str]]]
    clientMetadata: ReadOnly[NotRequired[dict[str, str]]]


class _CognitoPreSignUpResponse(TypedDict, total=False):
    autoConfirmUser: bool  # Whitelisted
    autoVerifyEmail: bool  # Whitelisted
    autoVerifyPhone: ReadOnly[bool]


class _CallerContext(TypedDict):
    awsSdkVersion: ReadOnly[str]
    clientId: ReadOnly[str]


class CognitoPreSignUpEvent(TypedDict):
    version: ReadOnly[str]
    triggerSource: ReadOnly[str]
    region: ReadOnly[str]
    userPoolId: ReadOnly[str]
    userName: ReadOnly[str]
    callerContext: ReadOnly[_CallerContext]
    request: ReadOnly[_CognitoPreSignUpRequest]
    response: ReadOnly[_CognitoPreSignUpResponse]


_STAGE: Final = os.environ.get("STAGE", "prod")
_LINKAGE_QUEUE_URL: Final = require("LINKAGE_QUEUE_URL")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


_EXTERNAL_PROVIDER_TRIGGER_SOURCE: Final = "PreSignUp_ExternalProvider"


logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


_sqs_queue: Final = SqsAdapter(_LINKAGE_QUEUE_URL)
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config


def handler(event: CognitoPreSignUpEvent, _context: Any):
    with use_metrics() as metrics:
        metrics.put_dimensions({MetricConstants.METHOD_NAME: "handler"})
        metrics.set_property(
            MetricConstants.EMAIL_ADDRESS,
            event["request"]["userAttributes"].get("email"),
        )
        metrics.set_property("CognitoSub", event["userName"])
        try:
            result = _handler(event)
        except _SignUpByProxyRequest as e:
            metrics.put_metric(MetricConstants.SUCCESS, 1)
            metrics.put_metric("NewSignupViaSocial", 1)
            raise Exception(e.reason)  # noqa: TRY002
        except _PreSignupError as e:
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception("Error in pre-signup handler")
            raise Exception(e.reason)  # noqa: TRY002
        except Exception:
            metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception("Error in pre-signup handler")
            raise
        else:
            metrics.put_metric(MetricConstants.SUCCESS, 1)
            metrics.put_metric("LinkExistingAccountToSocial", 1)
        finally:
            metrics.put_metric(MetricConstants.COUNT, 1)

    return result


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
        raise _MissingEmailError(error_message)

    checker = get_access_checker(_get_app_config(), _STAGE)
    if not checker.is_allowed(user_email):
        error_message = "User is not allowed to use PostDaddy. For more information, contact support."
        raise _UserNotAllowedError(error_message)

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
    raise _SignUpByProxyRequest(error_message)


class _PreSignupError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class _SignUpByProxyRequest(_PreSignupError):
    pass


class _MissingEmailError(_PreSignupError):
    pass


class _UserNotAllowedError(_PreSignupError):
    pass
