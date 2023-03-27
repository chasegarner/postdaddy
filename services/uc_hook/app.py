import logging
from typing import TypedDict, cast

from aws_lambda_powertools import Tracer

from shared.config import RootConfig, get_main_configuration
from shared.content.filesystem import (
    ContentFilesystem,
    ContentType,
    NewFileAttributes,
    NewFileAttributesBase,
)
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer, UcDeleter
from shared.content.uc_types import UcKeys, UcWebhookPayloadV07
from shared.dynamo import DynamoAdapter
from shared.error import InvalidInputError
from shared.secret import get_secret, get_typed_secret
from shared.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.subscription import SubscriptionManager
from shared.tc import trycast
from shared.types import LambdaContext, LambdaSqsEvent
from shared.usage import UsageManager
from shared.user import UserManager
from shared.util import require

if require("STAGE") == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
tracer = Tracer(service="UcHookService")


_STAGE = require("STAGE")
_IN_DEV_STAGE = _STAGE == "dev"
_DOMAIN_NAME = require("DOMAIN_NAME")
_ENC_KEY_SECRET_NAME = require("ENC_KEY_SECRET_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME = require("UC_SECRET_NAME")
_USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")

_app_config: RootConfig = get_main_configuration()
_enc_key = get_secret(_ENC_KEY_SECRET_NAME)["key"].encode("ascii")
_uc_keys = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer = UcAuthorizer(_uc_keys, _enc_key)
_content_dynamo_adapter = DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME)
_tag_manager = TagManager(_content_dynamo_adapter)
_content_manager = ContentFilesystem(_content_dynamo_adapter, _tag_manager, None)
_uc_deleter = UcDeleter(_uc_keys)
_allowed_content_types: frozenset[ContentType] = frozenset(["image", "video"])
_usage_manager = UsageManager(_USAGE_TABLE_NAME)
_subscription_manager = SubscriptionManager(DynamoAdapter(_SUBSCRIPTION_TABLE_NAME))
_user_manager = UserManager(DynamoAdapter(_USERS_TABLE_NAME))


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


def _validate_hook(message: Message):
    try:
        signature_header: str = message.get_attribute("Signature")
    except:
        logger.info("Request missing signature")
        return False

    signature_valid = _uc_authorizer.validate_webhook_signature(
        message.string_body, signature_header
    )

    if not signature_valid:
        logger.info("Request has bad signature")
        return False

    try:
        hook_target: str = message.json_body["hook"]["target"]
    except:
        logger.info("Hook is in incorrect format")
        return False

    if _DOMAIN_NAME not in hook_target:
        logger.info("Wrong domain name in target")
        return False

    return True


def _resolve_route(message: Message):
    try:
        target: str = message.json_body["hook"]["target"]
    except KeyError:
        logger.info("Could not find target in message payload")
        return None

    parts = target.split("/v1/", maxsplit=1)
    if len(parts) != 2:
        logger.info("Route path split has more than 2 parts")
        return None

    _domain, path = parts
    resolved_path = f"/{path}"

    logger.info("Resolved route path is %s", resolved_path)

    tracer.put_annotation("operation", f"{resolved_path}")

    return resolved_path


route_resolver = StringDictionaryRouteResolver(_resolve_route)
router = SqsRouter(route_resolver, validator=_validate_hook)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    global _app_config
    _app_config = get_main_configuration()
    return router.run(event)


@router.route("/content/file/uploaded")
def handle_file_uploaded(message: Message):
    logger.info("Received file uploaded hook from Uploadcare")
    _log_request(message)
    hook_data = _get_hook_payload(message)

    file_uuid = hook_data["data"]["uuid"]
    file_id = f"uc_{file_uuid}"

    tracer.put_metadata("file_id", file_id)

    try:
        metadata = _get_metadata_from_payload(hook_data)
    except RuntimeError:
        _uc_deleter.delete_file(file_uuid)
        tracer.put_metadata("upload_status", "invalid_token")
        _content_manager.record_file_upload_status(file_id, "bad_metadata")
        return True

    principal_id, user_id = _uc_authorizer.get_id_key_and_uid_from_user_token(
        metadata["token"]
    )

    if not principal_id or not user_id:
        logger.info("Bad token")
        _uc_deleter.delete_file(file_uuid)
        _content_manager.record_file_upload_status(file_id, "bad_token")
        tracer.put_metadata("upload_status", "invalid_token")
        return True

    tracer.put_annotation("user", user_id)
    tracer.put_annotation("principal", principal_id)

    file_attributes = _get_file_attributes_from_uc_file(user_id, hook_data, metadata)

    subscription = _subscription_manager.get_subscription(principal_id)
    is_user_email_verified = _user_manager.is_email_verified(user_id)
    limits = _subscription_manager.get_limits(
        subscription, _app_config["limits"], is_user_email_verified
    )
    allowed_limit = limits["storage_bytes"]

    if allowed_limit is not None:
        current_usage = _usage_manager.get_file_quota_info(principal_id)["size"]
        if current_usage + file_attributes["size"] > allowed_limit:
            logger.info("Principal %s is over quota", principal_id)
            _uc_deleter.delete_file(file_uuid)
            _content_manager.record_file_upload_status(file_id, "quota_exceeded")
            tracer.put_metadata("upload_status", "quota_exceeded")
            return True

    if file_attributes["type"] not in _allowed_content_types:
        # TODO: Signal the failure to the user accurately
        logger.info(
            "Deleting file since it's not an image or video; payload %s", hook_data
        )
        _uc_deleter.delete_file(file_uuid)
        _content_manager.record_file_upload_status(file_id, "bad_type")
        tracer.put_metadata("upload_status", "invalid_type")
        return True

    try:
        _content_manager.add_file(
            principal_id,
            file_id,
            file_attributes,
        )
    except InvalidInputError:
        logger.exception("Bad filename")
        _uc_deleter.delete_file(file_uuid)
        _content_manager.record_file_upload_status(file_id, "invalid_filename")
        tracer.put_metadata("upload_status", "invalid_filename")
        return True

    _content_manager.record_file_upload_status(file_id, "success")
    tracer.put_metadata("upload_status", "approved")

    return True


@router.route("/content/file/infected")
def handle_file_infected(message: Message):
    logger.warning(
        "Received file infected hook from Uploadcare; payload: %s", message.string_body
    )
    _log_request(message)
    hook_data = _get_hook_payload(message)

    file_uuid = hook_data["data"]["uuid"]
    file_id = f"uc_{file_uuid}"

    _content_manager.record_file_upload_status(file_id, "infected")

    return True


def _log_request(context: Message):
    logger.info("Body: %s", context.json_body)
    logger.info("Attributes: %s", context.get_attributes_string())


def _get_hook_payload(context: Message):
    payload = context.get_body_as(UcWebhookPayloadV07)
    if not payload:
        logger.warning(
            "Hook did not match modeled payload type. Payload is %s", context.json_body
        )
        return cast(UcWebhookPayloadV07, context.json_body)
    return payload


def _get_metadata_from_payload(payload: UcWebhookPayloadV07):
    raw_metadata = payload["data"]["metadata"]
    metadata = trycast(ExpectedMetadata, raw_metadata)
    if not metadata:
        logger.error("Incorrect metadata, received: %s", raw_metadata)
        raise RuntimeError("Incorrect request metadata")
    return metadata


def _get_file_attributes_from_uc_file(
    user_id: str, payload: UcWebhookPayloadV07, _metadata: ExpectedMetadata
):
    content_type = cast(ContentType, payload["data"]["content_info"]["mime"]["type"])
    attributes_base: NewFileAttributesBase = {
        "uploaded_by": user_id,
        "upload_date": payload["data"]["datetime_uploaded"],
        "filename": payload["data"]["original_filename"],
        "size": payload["data"]["size"],
        "nsfw": False,  # metadata["nsfw"],
        "tags": [],  # metadata["initial_tags"],
        "comment": "",
        "source": "uploadcare",
        "mime": payload["data"]["content_info"]["mime"]["mime"],
    }

    if content_type == "image":
        image_properties = payload["data"]["content_info"]["image"]  # type: ignore
        attributes: NewFileAttributes = {
            **attributes_base,
            "type": "image",
            "image": {
                "resolution": {
                    "x": image_properties["width"],
                    "y": image_properties["height"],
                },
                "transforms": "",
            },
        }
    elif content_type == "video":
        video_properties = payload["data"]["content_info"]["video"]  # type: ignore
        # TODO: Add duration as a property
        video_stream = video_properties["video"][0]
        attributes: NewFileAttributes = {
            **attributes_base,
            "type": "video",
            "video": {
                "resolution": {"x": video_stream["width"], "y": video_stream["height"]},
                "transforms": "",
            },
        }
    elif content_type == "audio":
        attributes: NewFileAttributes = {**attributes_base, "type": "audio"}
    else:
        attributes: NewFileAttributes = {**attributes_base, "type": "other"}

    return attributes
