from http import HTTPStatus
import logging
from typing import TypedDict, cast

from trycast import trycast  # type: ignore

from shared.content.filesystem import ContentFilesystem, ContentType, NewFileAttributes
from shared.content.uc import UcAuthorizer
from shared.content.uc_types import UcKeys, UcWebhookPayloadV07
from shared.dynamo import DynamoAdapter
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    Router,
    success,
)
from shared.secret import get_secret, get_typed_secret
from shared.types import LambdaContext, LambdaSqsEvent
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
_ENC_KEY_SECRET_NAME = require("ENC_KEY_SECRET_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
_CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME = require("UC_SECRET_NAME")

_enc_key = get_secret(_ENC_KEY_SECRET_NAME)["key"].encode("ascii")
_user_pool = UserPool(_USER_POOL_ID)
_uc_keys = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer = UcAuthorizer(_uc_keys, _enc_key)
_content_manager = ContentFilesystem(
    DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME), None
)


class ExpectedMetadata(TypedDict):
    token: str
    # initial_tags: list[str]
    # nsfw: bool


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


def handler(event: LambdaSqsEvent, _context: LambdaContext) -> list[str]:
    records = event["Records"]

    for record in records:
        logger.warning("Payload received, next line")
        logger.warning(record)

    return []


# def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
#     try:
#         return router.run(event)
#     except Exception:
#         logger.exception("Completely unhandled exception")
#         raise


@router.route("/content/file/uploaded", method=HttpMethod.POST)
def handle_file_uploaded(context: RequestContext):
    # TODO: Check if user is beyond file upload limits
    logger.info("Received file uploaded hook from Uploadcare")
    _log_request(context)
    hook_data = _get_hook_payload(context)
    metadata = _get_metadata_from_payload(hook_data)

    principal_id, user_id = _uc_authorizer.get_id_key_and_uid_from_user_token(
        metadata["token"]
    )

    if not principal_id or not user_id:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad token")

    file_attributes = _get_file_attributes_from_uc_file(user_id, hook_data, metadata)

    if file_attributes["type"]:
        # Block irrelevant content types
        # Delete the uploaded files
        # Return bad response
        pass

    _content_manager.add_file(
        principal_id,
        f"uc_{hook_data['data']['uuid']}",
        file_attributes,
    )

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


def _get_hook_payload(context: RequestContext):
    payload = trycast(UcWebhookPayloadV07, context.body)
    if not payload:
        logger.warn(
            "Hook did not match modeled payload type. Payload is %s", context.body
        )
        return cast(UcWebhookPayloadV07, context.body)
    return payload


def _get_metadata_from_payload(payload: UcWebhookPayloadV07):
    raw_metadata = payload["data"]["metadata"]
    metadata = trycast(ExpectedMetadata, raw_metadata)
    if not metadata:
        logger.error("Incorrect metadata, received: %s", raw_metadata)
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Incorrect request metadata")
    return metadata


def _get_file_attributes_from_uc_file(
    user_id: str, payload: UcWebhookPayloadV07, metadata: ExpectedMetadata
):
    content_type = cast(ContentType, payload["data"]["content_info"]["mime"]["type"])
    attributes: NewFileAttributes = {
        "uploaded_by": user_id,
        "upload_date": payload["data"]["datetime_uploaded"],
        "filename": payload["data"]["original_filename"],
        "size": payload["data"]["size"],
        "nsfw": False,  # metadata["nsfw"],
        "tags": [],  # metadata["initial_tags"],
        "type": content_type,
        "comment": "",
        "source": "uploadcare",
        "mime": payload["data"]["content_info"]["mime"]["mime"],
    }

    if content_type == "image":
        image_properties = payload["data"]["content_info"]["image"]  # type: ignore
        attributes["image"] = {
            "resolution": {
                "x": image_properties["width"],
                "y": image_properties["height"],
            },
            "transforms": "",
        }

    if content_type == "video":
        video_properties = payload["data"]["content_info"]["video"]  # type: ignore
        # TODO: Add duration as a property
        video_stream = video_properties["video"][0]
        attributes["video"] = {
            "resolution": {"x": video_stream["width"], "y": video_stream["height"]},
        }

    return attributes
