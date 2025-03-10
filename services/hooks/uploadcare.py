import logging
from typing import TYPE_CHECKING, Final, ReadOnly, TypedDict, cast

from aws_lambda_powertools import Tracer

from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaContext, LambdaSqsEvent
from shared.aws.secret import get_typed_secret
from shared.aws.sqs import SqsAdapter
from shared.aws.sqs_routing import Message, SqsRouter, StringDictionaryRouteResolver
from shared.config import ConfigGetter
from shared.content.filesystem import (
    ContentClassification,
    ContentFilesystem,
    ContentType,
    FilenameInUseError,
    NewFileAttributes,
    NewFileAttributesBase,
)
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer, UploadcareAdapter
from shared.content.uc_types import UcKeys, UcWebhookPayloadV07
from shared.environment import get_application_stage_name, require
from shared.error import InvalidInputError
from shared.event_manager import EventManager
from shared.events.model import EventType
from shared.principal import SimplePrincipal
from shared.subscription import SubscriptionManager
from shared.tc import trycast
from shared.usage import UsageManager
from shared.user import NativeUserManager, UserDoesNotExistError

if TYPE_CHECKING:
    from shared.events.content import DelayedDeleteFileEvent


_STAGE: Final = get_application_stage_name()

if _STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")


logging.getLogger().setLevel(logging.INFO)
logger: Final = logging.getLogger(__name__)
tracer: Final = Tracer(service="UcHookService")


_DOMAIN_NAME: Final = require("DOMAIN_NAME")
_CONTENT_FILESYSTEM_TABLE_NAME: Final = require("CONTENT_FILESYSTEM_TABLE_NAME")
_UC_SECRET_NAME: Final = require("UC_SECRET_NAME")
_USAGE_TABLE_NAME: Final = require("USAGE_TABLE_NAME")
_SUBSCRIPTION_TABLE_NAME: Final = require("SUBSCRIPTION_TABLE_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
_ALLOWED_CONTENT_TYPES: Final[frozenset[ContentType]] = frozenset(
    ["image", "animation", "video"]
)
_ALLOWED_MIME_TYPES: Final = frozenset(
    [
        "image/jpeg",
        "image/gif",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif",
        "image/avif",
        "image/bmp",
        "image/tiff",
        # TODO (PD-24): Add WebM support (and other common formats)
        # "video/webm",
        "video/mp4",
        "video/quicktime",
    ]
)
_FIFTEEN_MINUTES_IN_MILLISECONDS: Final = 900000
_ONE_HUNDRED_MEGABYTES_IN_BYTES: Final = int(1e8)
_TWENTY_MEGABYTES_IN_BYTES: Final = int(2e7)
_ONE_GIGABYTE_IN_BYTES: Final = int(1e9)

_uc_keys: Final = get_typed_secret(_UC_SECRET_NAME, UcKeys)
_uc_authorizer: Final = UcAuthorizer(_uc_keys, _STAGE)
_content_dynamo_adapter: Final = DynamoAdapter(_CONTENT_FILESYSTEM_TABLE_NAME)
_tag_manager: Final = TagManager(_content_dynamo_adapter)
_content_manager: Final = ContentFilesystem(_content_dynamo_adapter, _tag_manager, None)
_uc_deleter: Final = UploadcareAdapter(_uc_keys)
_usage_manager: Final = UsageManager(DynamoAdapter(_USAGE_TABLE_NAME))
_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_subscription_manager: Final = SubscriptionManager(
    DynamoAdapter(_SUBSCRIPTION_TABLE_NAME), _get_app_config
)
_user_manager: Final = NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME))
_event_manager: Final = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)
)


class ExpectedMetadata(TypedDict):
    token: ReadOnly[str]
    classification: ReadOnly[ContentClassification]
    # initial_tags: ReadOnly[list[str]]
    # nsfw: ReadOnly[bool]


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
    signature_header = message.get_string_attribute("Signature")

    if signature_header is None:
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
    except Exception:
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

    _domain, path = target.removeprefix("https://").split("/", maxsplit=1)

    resolved_path = f"/{path}"

    logger.info("Resolved route path is %s", resolved_path)

    tracer.put_annotation("operation", f"{resolved_path}")

    return resolved_path


route_resolver: Final = StringDictionaryRouteResolver(_resolve_route)
router: Final = SqsRouter(route_resolver, validator=_validate_hook)


@tracer.capture_lambda_handler
def handler(event: LambdaSqsEvent, _context: LambdaContext):
    return router.run(event)


@router.route("/content/file/uploaded")
def handle_file_uploaded(message: Message):
    logger.info("Received file uploaded hook from Uploadcare")
    _log_request(message)
    hook_data = _get_hook_payload(message)

    # If the initiator is not the api, this file was auto-generated (eg: video thumbnail, etc). Don't process it.
    try:
        initiator = hook_data["initiator"]["type"]
    except KeyError:
        pass
    else:
        if initiator != "api":
            return True

    file_uuid = hook_data["data"]["uuid"]
    file_id = f"uc_{file_uuid}"
    filename = hook_data["data"]["original_filename"]

    tracer.put_metadata("file_id", file_id)

    try:
        token = _get_token_from_payload(hook_data)
    except RuntimeError:
        if _STAGE == "prod":
            _uc_deleter.delete_file(file_uuid)
        tracer.put_metadata("upload_status", "invalid_token")
        _content_manager.record_file_upload_status(file_id, filename, "bad_metadata")
        return True

    stage, principal_id, user_id = _uc_authorizer.get_id_key_and_uid_from_user_token(
        token
    )

    if not stage or not principal_id or not user_id:
        logger.info("Bad token")
        if _STAGE == "prod":
            _uc_deleter.delete_file(file_uuid)
        _content_manager.record_file_upload_status(file_id, filename, "bad_token")
        tracer.put_metadata("upload_status", "invalid_token")
        return True

    # File is intended for a different stage, stop processing
    if stage != _STAGE:
        return True

    principal = SimplePrincipal.from_id(principal_id)

    try:
        metadata = _get_metadata_from_payload(hook_data)
    except RuntimeError:
        _delete_file(principal_id, file_uuid)
        tracer.put_metadata("upload_status", "bad_metadata")
        _content_manager.record_file_upload_status(file_id, filename, "bad_metadata")
        return True

    tracer.put_annotation("user", user_id)
    tracer.put_annotation("principal", principal_id)

    file_attributes = _get_file_attributes_from_uc_file(user_id, hook_data, metadata)

    subscription = _subscription_manager.get_subscription(principal.entity_id)
    try:
        is_user_email_verified = _user_manager.get_user(user_id).email_verified
    except UserDoesNotExistError:
        _delete_file(principal_id, file_uuid)
        tracer.put_metadata("upload_status", "bad_user")
        _content_manager.record_file_upload_status(file_id, filename, "bad_user")
        return True
    limits = _subscription_manager.get_limits(
        subscription, email_verified=is_user_email_verified
    )
    allowed_limit = limits["storage_bytes"]

    if allowed_limit is not None:
        current_usage = _usage_manager.get_file_quota_info(principal_id)["size"]
        if current_usage + file_attributes["size"] > allowed_limit:
            logger.info("Principal %s is over quota", principal_id)
            _delete_file(principal_id, file_uuid)
            _content_manager.record_file_upload_status(
                file_id, filename, "quota_exceeded"
            )
            tracer.put_metadata("upload_status", "quota_exceeded")
            return True

    if file_attributes["type"] not in _ALLOWED_CONTENT_TYPES:
        logger.info(
            "Deleting file since it's not an image or video; payload %s", hook_data
        )
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(file_id, filename, "bad_type")
        tracer.put_metadata("upload_status", "invalid_type")
        return True

    if file_attributes["mime"] not in _ALLOWED_MIME_TYPES:
        logger.info("Deleting file since it's not an allowed MIME type: %s", hook_data)
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(file_id, filename, "disallowed_mime")
        tracer.put_metadata("upload_status", "invalid_type")
        return True

    if (
        file_attributes["type"] == "animation"
        and file_attributes["size"] > _ONE_HUNDRED_MEGABYTES_IN_BYTES
    ):
        logger.info(
            "Deleting animated GIF file since it's larger than 100MB: %s", hook_data
        )
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(
            file_id, filename, "max_gif_size_exceeded"
        )
        tracer.put_metadata("upload_status", "max_gif_size_exceeded")
        return True
    elif (
        file_attributes["type"] == "image"
        and file_attributes["size"] > _TWENTY_MEGABYTES_IN_BYTES
    ):
        logger.info("Deleting image file since it's larger than 20MB: %s", hook_data)
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(
            file_id, filename, "max_image_size_exceeded"
        )
        tracer.put_metadata("upload_status", "max_image_size_exceeded")
        return True
    elif (
        file_attributes["type"] == "video"
        and file_attributes["size"] > _ONE_GIGABYTE_IN_BYTES
    ):
        logger.info("Deleting video file since it's larger than 1GB: %s", hook_data)
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(
            file_id, filename, "max_video_size_exceeded"
        )
        tracer.put_metadata("upload_status", "max_video_size_exceeded")
        return True

    # TODO (PD-25): Also validate this on the client side so we don't have to upload the entire video just to reject it
    if (
        file_attributes["type"] == "video"
        and file_attributes["video"]["duration"] > _FIFTEEN_MINUTES_IN_MILLISECONDS
    ):
        logger.info(
            "Deleting file since it's a video longer than 15 minutes: %s", hook_data
        )
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(
            file_id, filename, "max_duration_exceeded"
        )
        tracer.put_metadata("upload_status", "max_duration_exceeded")
        return True

    try:
        _content_manager.add_file(
            principal_id,
            file_id,
            file_attributes,
        )
    except InvalidInputError:
        logger.exception("Bad filename")
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(
            file_id, filename, "invalid_filename"
        )
        tracer.put_metadata("upload_status", "invalid_filename")
        return True
    except FilenameInUseError:
        logger.exception("Filename conflict")
        _delete_file(principal_id, file_uuid)
        _content_manager.record_file_upload_status(file_id, filename, "filename_taken")
        tracer.put_metadata("upload_status", "filename_taken")
        return True

    _content_manager.record_file_upload_status(file_id, filename, "success")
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
    filename = hook_data["data"]["original_filename"]

    _content_manager.record_file_upload_status(file_id, filename, "infected")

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


def _get_token_from_payload(payload: UcWebhookPayloadV07):
    raw_metadata = payload["data"]["metadata"]
    token = raw_metadata.get("token")
    if not token:
        error_message = "No token in metadata payload"
        raise RuntimeError(error_message)
    return token


def _get_metadata_from_payload(payload: UcWebhookPayloadV07):
    raw_metadata = payload["data"]["metadata"]
    metadata = trycast(ExpectedMetadata, raw_metadata)
    if not metadata:
        error_message = "Bad metadata payload"
        raise RuntimeError(error_message)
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
        "classification": _metadata["classification"],
        "tags": [],  # metadata["initial_tags"],
        "comment": "",
        "source": "uploadcare",
        "mime": payload["data"]["content_info"]["mime"]["mime"],
    }

    if content_type == "image":
        image_properties = payload["data"]["content_info"].get("image")
        if image_properties is None:
            error_message = "Uploadcare image message contains no image payload"
            raise RuntimeError(error_message)
        is_animated = image_properties["sequence"]
        if is_animated:
            attributes: NewFileAttributes = {
                **attributes_base,
                "type": "animation",
                "image": {
                    "resolution": {
                        "x": image_properties["width"],
                        "y": image_properties["height"],
                    },
                    "transforms": None,
                },
            }
        else:
            attributes: NewFileAttributes = {
                **attributes_base,
                "type": "image",
                "image": {
                    "resolution": {
                        "x": image_properties["width"],
                        "y": image_properties["height"],
                    },
                    "transforms": None,
                },
            }
    elif content_type == "video":
        video_properties = payload["data"]["content_info"].get("video")
        if video_properties is None:
            error_message = "Uploadcare video message contains no video payload"
            raise RuntimeError(error_message)
        # TODO: Add duration as a property
        video_stream = video_properties["video"][0]
        attributes: NewFileAttributes = {
            **attributes_base,
            "type": "video",
            "video": {
                "resolution": {"x": video_stream["width"], "y": video_stream["height"]},
                "duration": video_properties["duration"],
                "codec": video_stream["codec"],
                "transforms": None,
            },
        }
    elif content_type == "audio":
        attributes: NewFileAttributes = {**attributes_base, "type": "audio"}
    else:
        attributes: NewFileAttributes = {**attributes_base, "type": "other"}

    return attributes


def _delete_file(principal_id: str, uuid: str):
    delete_event: DelayedDeleteFileEvent = {
        "event_type": EventType.DELETE_FILE_DELAYED,
        "payload": {"uuid": uuid},
    }
    _event_manager.run_event(
        principal_id,
        delete_event,
        delay_in_seconds=900,
        retry_config={"max_retries": 3},
    )
