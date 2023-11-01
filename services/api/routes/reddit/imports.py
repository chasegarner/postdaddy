import hashlib
from http import HTTPStatus
import logging
from typing import NotRequired, TypedDict

from api.request import create_standalone_post, import_csv, normalize_csv
from api.router import (
    get_app_config,
    get_controller,
    get_enc_key,
    router,
    user_operations_controller,
)
from shared.common_routing import resolve_timezone
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    TypedErrorResponse,
    respond,
    success,
)
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.tc import trycast
from shared.util import make_short_uuid

logger = logging.getLogger(__name__)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.GET)
def get_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_get_csv_import_results_request(context)
    controller = get_controller(principal)

    if import_id := request.get("import_id"):
        timezone = resolve_timezone(
            request.get("localzone"),
            user_operations_controller.get_settings(principal.user),
        )

        result = controller.get_imported_posts(principal, import_id, timezone)
        if not result:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Import session does not exist")
    else:
        sessions = controller.get_open_import_sessions(principal)
        return success({"sessions": sessions})

    return success(
        {"session": controller.get_import_record(principal, import_id), "posts": result}
    )


class _GetBestTimesRequest(TypedDict):
    session: str
    entries: list[int]
    localzone: NotRequired[str]


@router.authorized_route("/reddit/posts/import/select", method=HttpMethod.POST)
def reload_pending_posts(context: RequestContext, principal: Principal):
    request = trycast(_GetBestTimesRequest, context.body)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing params")

    controller = get_controller(principal)
    timezone = resolve_timezone(
        request.get("localzone"),
        user_operations_controller.get_settings(principal.user),
    )

    posts = controller.get_imported_posts_subset(
        principal, request["session"], request["entries"], timezone
    )

    return success({"posts": posts})


@router.authorized_route("/reddit/posts/import", method=HttpMethod.PUT)
def authorize_upload(context: RequestContext, principal: Principal):
    request = import_csv.validate_authorize_upload_request(context)

    # TODO: Token should also include expiry time
    token = f"{principal.entity_id}///{request['filename']}///{request['checksum']}"

    return success(
        {"token": encrypt_and_b64_str(token, get_enc_key())},
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
def import_posts_from_csv(context: RequestContext, principal: Principal):
    # TODO: Rate-limit this call, especially because it can be abused.

    controller = get_controller(principal)

    if controller.get_open_import_session_count(principal) > 20:
        raise TypedErrorResponse(HTTPStatus.INSUFFICIENT_STORAGE, "limit-exceeded")

    token = context.query_params.get("token")

    if not token:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Missing upload token")

    result = decrypt_and_ub64_str(token, get_enc_key())

    # Using / because it's forbidden in filenames on all platforms
    parts = result.split("///")

    if len(parts) != 3:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "bad-token")

    if parts[0] != principal.entity_id:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "bad-token",
            {"reason": f"{parts[0]} != {principal.entity_id}"},
        )

    checksum = hashlib.md5(context.body.encode("utf-8")).hexdigest()  # noqa: S324

    if parts[2] != checksum:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "bad-token")

    try:
        import_results, truncated = import_csv.validate_import_csv_data(context.body)
    except normalize_csv.InvalidCsvHeaderError as e:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "csv",
            {"missing": e.missing_keys, "unknown": e.unknown_keys},
        )
    except normalize_csv.BadCsvSchemaError as e:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST, "conflict", {"fields": e.conflicts}
        )
    except normalize_csv.DuplicateColumnsError as e:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "duplicate-columns",
            {"duplicates": e.duplicates},
        )
    except normalize_csv.NotACsvFile:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "badcsv",
        )

    import_id = make_short_uuid()

    controller.import_posts(principal, import_id, parts[1], import_results)

    return respond(
        HTTPStatus.OK,
        {"import_id": import_id, "truncated": truncated},
    )


@router.authorized_route("/reddit/posts/import", method=HttpMethod.DELETE)
def delete_import_session(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_open_session_request(context)

    controller = get_controller(principal)
    deleted_session = controller.delete_open_import_session(
        principal, request["import_id"]
    )

    return success({"deleted": deleted_session})


@router.authorized_route("/reddit/posts/import/accept", method=HttpMethod.POST)
def accept_imported_posts(context: RequestContext, principal: Principal):
    request = import_csv.validate_accept_csv_import_results_request(context)

    controller = get_controller(principal)

    timezone = resolve_timezone(
        request.get("localzone"),
        user_operations_controller.get_settings(principal.user),
    )

    accepted, errors = controller.accept_imported_posts(
        principal, request["import_id"], timezone, get_app_config()["limits"]
    )

    if errors:
        return respond(
            HTTPStatus.MULTI_STATUS,
            {"status": "success", "succeeded": len(accepted), "errors": errors},
        )

    return success({"succeeded": len(accepted)})


@router.authorized_route("/reddit/posts/import/delete", method=HttpMethod.PUT)
def mark_pending_import_as_deleted(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_restore_pending_post_request(context)
    controller = get_controller(principal)

    controller.delete_imported_post(principal, request["import_id"], request["index"])

    return success({"deleted": request["index"]})


@router.authorized_route("/reddit/posts/import/restore", method=HttpMethod.PUT)
def mark_pending_import_as_restored(context: RequestContext, principal: Principal):
    request = import_csv.validate_delete_restore_pending_post_request(context)
    controller = get_controller(principal)

    controller.restore_imported_post(principal, request["import_id"], request["index"])

    return success({"restored": request["index"]})


@router.authorized_route("/reddit/posts/import/update", method=HttpMethod.PUT)
def update_pending_post(context: RequestContext, principal: Principal):
    request = create_standalone_post.validate_update_pending_post_request(context)

    controller = get_controller(principal)
    existing_post = controller.get_imported_post(
        principal, request["import_id"], request["index"]
    )

    if not existing_post:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Post does not exist.")

    updated_post, display = controller.update_imported_post(
        principal, request["import_id"], request["index"], request["post"]
    )

    return success(
        {
            "updated": {
                "data": {
                    **existing_post,
                    "edited_after_upload": True,
                    "errors": None,
                    **updated_post,
                },
                "display": display,
            }
        }
    )
