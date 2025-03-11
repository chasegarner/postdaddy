import hashlib
from http import HTTPStatus
import logging
from typing import Any, Final, TypedDict

from litestar import Request, Response, delete, get, post, put
from msgspec import Struct

from api.model import SuccessResponse
from api.request import create_standalone_post, import_csv, normalize_csv
from api.router import (
    controller,
    get_app_config,
    get_enc_key,
    get_principal,
    user_operations_controller,
)
from shared.common_routing import resolve_timezone
from shared.importer import UserVisibleSessionRecord
from shared.reddit.post_model import DisplayCsvValidatedRedditPostStub
from shared.routing import ErrorResponse, TypedErrorResponse
from shared.simple_enc import decrypt_and_ub64_str, encrypt_and_b64_str
from shared.util import make_short_uuid

logger: Final = logging.getLogger(__name__)


class OpenImportSessionsResponse(TypedDict):
    sessions: list[UserVisibleSessionRecord]


@get("/reddit/posts/import")
async def get_open_import_sessions(
    request: Request,
) -> SuccessResponse[OpenImportSessionsResponse]:
    principal: Final = get_principal(request)
    sessions = controller.get_open_import_sessions(principal)
    return SuccessResponse(data={"sessions": sessions})


class ImportSessionParams(Struct, frozen=True):
    localzone: str | None = None


class ImportSessionResponse(TypedDict):
    session: UserVisibleSessionRecord
    posts: list[DisplayCsvValidatedRedditPostStub]


@get("/reddit/posts/import/{import_id:str}")
async def get_import_session(
    request: Request, import_id: str, query: ImportSessionParams
) -> SuccessResponse[ImportSessionResponse]:
    principal: Final = get_principal(request)

    timezone = resolve_timezone(
        query.localzone,
        user_operations_controller.get_settings(principal.user),
    )

    session = controller.get_import_record(principal, import_id)
    result = controller.get_imported_posts(principal, import_id, timezone)

    if session is None or result is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Import session does not exist")

    return SuccessResponse(data={"session": session, "posts": result})


class _GetBestTimesRequest(Struct, frozen=True):
    entries: list[int]
    localzone: str | None = None


class ReloadPendingPostsResponse(TypedDict):
    posts: list[DisplayCsvValidatedRedditPostStub]


@post("/reddit/posts/import/{import_id:str}/select")
async def reload_pending_posts(
    request: Request, import_id: str, data: _GetBestTimesRequest
) -> SuccessResponse[ReloadPendingPostsResponse]:
    principal: Final = get_principal(request)

    timezone = resolve_timezone(
        data.localzone,
        user_operations_controller.get_settings(principal.user),
    )

    posts = controller.get_imported_posts_subset(
        principal, import_id, data.entries, timezone
    )

    return SuccessResponse(data={"posts": posts})


class AuthorizeUploadBody(Struct, frozen=True):
    checksum: str
    filename: str


class AuthorizeUploadResponse(TypedDict):
    token: str


@put("/reddit/posts/import")
async def authorize_upload(
    request: Request, data: AuthorizeUploadBody
) -> SuccessResponse[AuthorizeUploadResponse]:
    principal: Final = get_principal(request)

    # TODO: Token should also include expiry time
    token = f"{principal.entity_id}///{data.filename}///{data.checksum}"

    return SuccessResponse(
        data={"token": encrypt_and_b64_str(token, get_enc_key())},
    )


class ImportPostsFromCsvResponse(TypedDict):
    import_id: str
    truncated: bool


# @router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
@post("/reddit/posts/import")
async def import_posts_from_csv(
    request: Request,
) -> SuccessResponse[ImportPostsFromCsvResponse]:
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

    return SuccessResponse(
        data={"import_id": import_id, "truncated": truncated},
    )


class DeleteImportSessionResponse(TypedDict):
    deleted: str


@delete("/reddit/posts/import/{import_id:str}", status_code=HTTPStatus.OK)
async def delete_import_session(
    request: Request, import_id: str
) -> SuccessResponse[DeleteImportSessionResponse]:
    principal: Final = get_principal(request)

    deleted_session = controller.delete_open_import_session(principal, import_id)

    return SuccessResponse(data={"deleted": deleted_session})


class AcceptImportedPostsResponse(TypedDict):
    accepted: int


# TODO (WSGI): Return type
@post("/reddit/posts/import/{import_id:str}/accept", status_code=HTTPStatus.OK)
async def accept_imported_posts(
    request: Request, import_id: str, data: ImportSessionParams
) -> SuccessResponse[AcceptImportedPostsResponse] | Response[Any]:
    # TODO (WGSI): Typings on response types
    principal: Final = get_principal(request)

    timezone = resolve_timezone(
        data.localzone,
        user_operations_controller.get_settings(principal.user),
    )

    accepted, errors = controller.accept_imported_posts(
        principal, import_id, timezone, get_app_config()["limits"]
    )

    if errors:
        return Response(
            {
                "status": "success",
                "data": {"accepted": len(accepted), "errors": errors},
            },
            status_code=HTTPStatus.MULTI_STATUS,
        )

    result: AcceptImportedPostsResponse = {"accepted": len(accepted)}
    return SuccessResponse(data=result)


class DeletePostInImportResponse(TypedDict):
    deleted: int


@put("/reddit/posts/import/{import_id:str}/delete/{index:int}")
async def mark_pending_import_as_deleted(
    request: Request, import_id: str, index: int
) -> SuccessResponse[DeletePostInImportResponse]:
    principal: Final = get_principal(request)

    controller.delete_imported_post(principal, import_id, index)

    return SuccessResponse(data={"deleted": index})


class RestorePostInImportResponse(TypedDict):
    restored: int


@put("/reddit/posts/import/{import_id:str}/restore/{index:int}")
async def mark_pending_import_as_restored(
    request: Request, import_id: str, index: int
) -> SuccessResponse[RestorePostInImportResponse]:
    principal: Final = get_principal(request)

    controller.restore_imported_post(principal, import_id, index)

    return SuccessResponse(data={"restored": index})


@put("/reddit/posts/import/{import_id:str}/update/{index:int}")
async def update_pending_post(
    request: Request, import_id: str, index: int
) -> SuccessResponse[Any]:
    # TODO (WSGI): Return type, other notes
    principal: Final = get_principal(request)
    update_request = create_standalone_post.validate_standalone_post_request(
        await request.json()
    )

    existing_post = controller.get_imported_post(principal, import_id, index)

    if not existing_post:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Post does not exist.")

    updated_post, display = controller.update_imported_post(
        principal,
        import_id,
        index,
        update_request,
    )

    return SuccessResponse(
        data={
            "updated": {
                "data": {
                    **existing_post,
                    # This is absolutely the wrong level of abstraction for this
                    "edited_after_upload": True,
                    "errors": None,
                    **updated_post,
                },
                "display": display,
            }
        }
    )


ROUTES = (
    get_open_import_sessions,
    get_import_session,
    reload_pending_posts,
    authorize_upload,
    import_posts_from_csv,
    delete_import_session,
    accept_imported_posts,
    mark_pending_import_as_deleted,
    mark_pending_import_as_restored,
    update_pending_post,
)
