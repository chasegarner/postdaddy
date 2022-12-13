from http import HTTPStatus
import logging
from typing import cast, TypedDict

from pyuploadcare import Uploadcare
from trycast import trycast  # type: ignore

from shared.content.filesystem import ContentFilesystem
from shared.content.uc import UcAuthorizer
from shared.content.uc_types import UcKeys, UcWebhookPayloadV07
from shared.dynamo import DynamoAdapter
from shared.principal import Principal, ProxyPrincipal
from shared.routing import (
    HttpMethod,
    ErrorResponse,
    PrincipalRouter,
    RequestContext,
    Router,
    success,
)
from shared.secret import get_typed_secret
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import UserPool
from shared.util import require


if require("STAGE") == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


_STAGE = require("STAGE")
_IN_DEV_STAGE = _STAGE == "dev"
_DOMAIN_NAME = require("DOMAIN_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
_CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME = require("UC_SECRET_NAME")

_user_pool = UserPool(_USER_POOL_ID)
_uc_keys = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer = UcAuthorizer(_uc_keys)
_content_manager = ContentFilesystem(
    DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME),
    Uploadcare(_uc_keys["public_key"], _uc_keys["secret_key"]),
)


class ExpectedMetadata(TypedDict):
    principal_id: str
    context_id: str
    user_sub: str
    initial_tags: list[str]


# TODO: This is wrong because we can't trust the identity source coming
# from the client. We need to pass a token down with the signed URL parameters
# to cross-link to the user.

# def _build_user_from_metadata(context: RequestContext):
#     metadata = _load_metadata_from_payload(context)

#     user = _user_pool.get_user_via_username(metadata["user_sub"])
#     if not user:
#         raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found")

#     return ProxyPrincipal(
#         entity_id=metadata["principal_id"],
#         context_id=metadata["context_id"],
#         user=user,
#         _spoofed=False,
#     )


# def _load_metadata_from_payload(context: RequestContext):
#     response = cast(UcWebhookPayloadV07, context.body)

#     # TODO: cryptographically verify the payload

#     try:
#         raw_metadata = response["data"]["metadata"]
#     except Exception:
#         raise ErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "Bad request data")

#     metadata = trycast(ExpectedMetadata, raw_metadata)

#     if not metadata:
#         raise ErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "")

#     return metadata


def _validate_hook(context: RequestContext):
    try:
        signature_header: str = context.headers["X-Uc-Signature"]
    except:
        return False, "Missing signature"

    signature_valid = _uc_authorizer.validate_webhook_signature(
        context.raw_body, signature_header
    )

    if not signature_valid:
        return False, "Bad signature"

    try:
        hook_target: str = context.body["hook"]["target"]
    except:
        return False, "Bad hook format"

    if not _DOMAIN_NAME in hook_target:
        return False, "Wrong domain"

    return True, ""


# router = PrincipalRouter(_build_user_from_metadata)
router = Router(development=_IN_DEV_STAGE, request_validator=_validate_hook)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


@router.route("/content/file/uploaded", method=HttpMethod.POST)
def handle_file_uploaded(context: RequestContext):
    # TODO: Check if user is beyond file upload limits
    logger.info("Received file uploaded hook from Uploadcare")
    _log_request(context)
    return success()


@router.route("/content/file/infected", method=HttpMethod.POST)
def handle_file_infected(context: RequestContext):
    logger.info("Received file infected hook from Uploadcare")
    _log_request(context)
    return success()


def _log_request(context: RequestContext):
    logger.info("Body: %s", context.body)
    logger.info("Headers: %s", context.headers)
    logger.info("Params: %s", context.query_params)
