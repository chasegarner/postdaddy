import hashlib
from http import HTTPStatus
import logging
from typing import Final

from litestar import Request, delete, get, post, put
from msgspec import Struct

from api.request import create_standalone_post, import_csv, normalize_csv
from api.router import (
    controller,
    get_app_config,
    get_enc_key,
    get_principal,
    user_operations_controller,
)
from shared.common_routing import resolve_timezone
from shared.routing import ErrorResponse, TypedErrorResponse, respond, success
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.util import make_short_uuid

logger: Final = logging.getLogger(__name__)


# @router.authorized_route("/reddit/posts/import", method=HttpMethod.GET)
@get("/reddit/posts/import")
async def get_imported_posts(request: Request):
    principal: Final = get_principal(request)
    import_request = import_csv.validate_get_csv_import_results_request(
        request.query_params
    )

    if import_id := import_request.get("import_id"):
        timezone = resolve_timezone(
            import_request.get("localzone"),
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


class _GetBestTimesRequest(Struct, frozen=True):
    session: str
    entries: list[int]
    localzone: str | None = None


# @router.authorized_route("/reddit/posts/import/select", method=HttpMethod.POST)
@post("/reddit/posts/import/select")
async def reload_pending_posts(request: Request, data: _GetBestTimesRequest):
    principal: Final = get_principal(request)

    timezone = resolve_timezone(
        data.localzone,
        user_operations_controller.get_settings(principal.user),
    )

    posts = controller.get_imported_posts_subset(
        principal, data.session, data.entries, timezone
    )

    return success({"posts": posts})


# @router.authorized_route("/reddit/posts/import", method=HttpMethod.PUT)
@put("/reddit/posts/import")
async def authorize_upload(request: Request):
    principal: Final = get_principal(request)

    upload_request = import_csv.validate_authorize_upload_request(await request.json())

    # TODO: Token should also include expiry time
    token = f"{principal.entity_id}///{upload_request['filename']}///{upload_request['checksum']}"

    return success(
        {"token": encrypt_and_b64_str(token, get_enc_key())},
    )


# @router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
@post("/reddit/posts/import")
async def import_posts_from_csv(request: Request):
    principal: Final = get_principal(request)

    # TODO: Rate-limit this call, especially because it can be abused.

    if controller.get_open_import_session_count(principal) > 20:
        raise TypedErrorResponse(HTTPStatus.INSUFFICIENT_STORAGE, "limit-exceeded")

    token = request.query_params.get("token")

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
        )

    body = (await request.body()).decode("utf-8")

    checksum = hashlib.md5(body.encode("utf-8")).hexdigest()  # noqa: S324

    if parts[2] != checksum:
        raise TypedErrorResponse(HTTPStatus.BAD_REQUEST, "bad-token")

    try:
        import_results, truncated = import_csv.validate_import_csv_data(body)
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


# @router.authorized_route("/reddit/posts/import", method=HttpMethod.DELETE)
@delete("/reddit/posts/import")
async def delete_import_session(request: Request):
    principal: Final = get_principal(request)
    delete_request = import_csv.validate_delete_open_session_request(
        await request.json()
    )

    deleted_session = controller.delete_open_import_session(
        principal, delete_request["import_id"]
    )

    return success({"deleted": deleted_session})


# @router.authorized_route("/reddit/posts/import/accept", method=HttpMethod.POST)
@post("/reddit/posts/import/accept")
async def accept_imported_posts(request: Request):
    principal: Final = get_principal(request)
    accept_request = import_csv.validate_accept_csv_import_results_request(
        await request.json()
    )

    timezone = resolve_timezone(
        accept_request.get("localzone"),
        user_operations_controller.get_settings(principal.user),
    )

    accepted, errors = controller.accept_imported_posts(
        principal, accept_request["import_id"], timezone, get_app_config()["limits"]
    )

    if errors:
        return respond(
            HTTPStatus.MULTI_STATUS,
            {"status": "success", "succeeded": len(accepted), "errors": errors},
        )

    return success({"succeeded": len(accepted)})


# @router.authorized_route("/reddit/posts/import/delete", method=HttpMethod.PUT)
@put("/reddit/posts/import/delete")
async def mark_pending_import_as_deleted(request: Request):
    principal: Final = get_principal(request)
    delete_request = import_csv.validate_delete_restore_pending_post_request(
        await request.json()
    )

    controller.delete_imported_post(
        principal, delete_request["import_id"], delete_request["index"]
    )

    return success({"deleted": delete_request["index"]})


# @router.authorized_route("/reddit/posts/import/restore", method=HttpMethod.PUT)
@put("/reddit/posts/import/restore")
async def mark_pending_import_as_restored(request: Request):
    principal: Final = get_principal(request)
    restore_request = import_csv.validate_delete_restore_pending_post_request(
        await request.json()
    )

    controller.restore_imported_post(
        principal, restore_request["import_id"], restore_request["index"]
    )

    return success({"restored": restore_request["index"]})


# @router.authorized_route("/reddit/posts/import/update", method=HttpMethod.PUT)
@put("/reddit/posts/import/update")
async def update_pending_post(request: Request):
    principal: Final = get_principal(request)
    update_request = create_standalone_post.validate_update_pending_post_request(
        await request.json()
    )

    existing_post = controller.get_imported_post(
        principal, update_request["import_id"], update_request["index"]
    )

    if not existing_post:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Post does not exist.")

    updated_post, display = controller.update_imported_post(
        principal,
        update_request["import_id"],
        update_request["index"],
        update_request["post"],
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


ROUTES = (
    get_imported_posts,
    reload_pending_posts,
    authorize_upload,
    import_posts_from_csv,
    delete_import_session,
    accept_imported_posts,
    mark_pending_import_as_deleted,
    mark_pending_import_as_restored,
    update_pending_post,
)
