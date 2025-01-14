from http import HTTPStatus
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict

from litestar import Request, delete, get, post, put
from msgspec import Struct

from api.router import files_controller, get_principal
from shared.content.filesystem import ContentClassification, ContentType
from shared.post_model import LifecycleStatus
from shared.reddit.file_metadata import RedditPostDestinationFilter
from shared.routing import ErrorResponse, respond, success
from shared.tc import trycast


# @router.authorized_route("/content/upload/get-link", method=HttpMethod.GET)
@get("/content/upload/get-link")
def get_signed_upload_url(request: Request):
    principal: Final = get_principal(request)
    params = files_controller.get_signed_upload_url_params(principal)
    if params:
        return success({"params": params})
    return respond(HTTPStatus.PAYMENT_REQUIRED, {"status": "limit_exceeded"})


class _UpdateFilenameRequest(Struct, frozen=True):
    name: str


# @router.authorized_route("/content/update/filename", method=HttpMethod.PUT)
@put("/content/{file_id:str}/filename")
def update_filename(request: Request, file_id: str, data: _UpdateFilenameRequest):
    principal: Final = get_principal(request)

    updated_file = files_controller.update_content_filename(
        principal, file_id, data.name
    )

    return success({"file": updated_file})


class _UpdateTagRequest(Struct, frozen=True):
    tag: str


# @router.authorized_route("/content/update/tags", method=HttpMethod.POST)
@post("/content/{file_id:str}/tags")
def add_tag(request: Request, file_id: str, data: _UpdateTagRequest):
    principal: Final = get_principal(request)

    tag = files_controller.add_tag_to_file(principal, file_id, data.tag)

    return success({"added": tag})


# @router.authorized_route("/content/update/tags", method=HttpMethod.DELETE)
@delete("/content/{file_id:str}/tags")
def delete_tag(request: Request, file_id: str, data: _UpdateTagRequest):
    principal: Final = get_principal(request)

    tag = files_controller.delete_tag_from_file(
        principal,
        file_id,
        data.tag,
    )

    return success({"deleted": tag})


class _UpdateCommentRequest(Struct, frozen=True):
    comment: str


# @router.authorized_route("/content/update/comment", method=HttpMethod.PUT)
@put("/content/{file_id:str}/comment")
def update_comment(request: Request, file_id: str, data: _UpdateCommentRequest):
    principal: Final = get_principal(request)

    updated_file = files_controller.update_content_comment(
        principal, file_id, data.comment
    )

    return success({"file": updated_file})


class _UpdateNsfwStatusRequest(Struct, frozen=True):
    classification: ContentClassification


# @router.authorized_route("/content/update/classification", method=HttpMethod.PUT)
@put("/content/{file_id:str}/classification")
def update_content_classification(
    request: Request, file_id: str, data: _UpdateNsfwStatusRequest
):
    principal: Final = get_principal(request)

    updated_file = files_controller.update_content_classification(
        principal, file_id, data.classification
    )

    return success({"file": updated_file})


class _GetAllContentRequest(TypedDict):
    by: ReadOnly[Literal["name", "upload_date", "last_posted"]]
    order: ReadOnly[Literal["ascending", "descending"]]
    tag: ReadOnly[NotRequired[str]]
    classification: ReadOnly[NotRequired[ContentClassification]]
    type: ReadOnly[NotRequired[ContentType]]
    submission_status: ReadOnly[NotRequired[Literal["unused", "used"]]]
    submission_subreddit: ReadOnly[NotRequired[str]]


# @router.authorized_route("/content/all", method=HttpMethod.GET)
@get("/content/all")
def get_all_content(request: Request):
    principal: Final = get_principal(request)
    params = trycast(_GetAllContentRequest, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid sort parameters")

    if submission_status := params.get("submission_status"):
        if submission_status == "unused":
            subreddit_filter: RedditPostDestinationFilter | None = {
                "status": "unused",
                "subreddit": params.get("submission_subreddit"),
            }
        else:
            subreddit_filter = {
                "status": [
                    LifecycleStatus.ATTENTION,
                    LifecycleStatus.COMPLETED,
                    LifecycleStatus.SCHEDULED,
                ],
                "subreddit": params.get("submission_subreddit"),
            }
    else:
        subreddit_filter = None

    all_files_and_cursor = files_controller.get_all_files(
        principal,
        sort_by=params["by"],
        ascending=params["order"] == "ascending",
        tag=params.get("tag"),
        content_type=params.get("type"),
        content_classification=params.get("classification"),
        subreddit_filter=subreddit_filter,
    )
    return success(all_files_and_cursor)


class _GetAllContentSubsequent(TypedDict):
    next: ReadOnly[str]


# @router.authorized_route("/content/all/more", method=HttpMethod.GET)
@get("/content/all/more")
def get_all_content_subsequent(request: Request):
    principal: Final = get_principal(request)
    params = trycast(_GetAllContentSubsequent, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid cursor")

    all_files_and_cursor = files_controller.get_all_files_subsequent(
        principal, params["next"]
    )
    return success(all_files_and_cursor)


# @router.authorized_route("/content", method=HttpMethod.GET)
@get("/content/{file_id:str}")
def get_single_file(request: Request, file_id: str):
    principal: Final = get_principal(request)

    file_info = files_controller.get_single_file(principal, file_id)

    if file_info is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Content not found")

    return success(
        {
            "file": file_info,
        }
    )


class _CheckFileDependencyRequest(Struct, frozen=True):
    files: list[str]


# @router.authorized_route("/content/pre-delete", method=HttpMethod.DELETE)
@delete("/content/pre-delete")
def check_for_file_dependencies(request: Request, data: _CheckFileDependencyRequest):
    principal: Final = get_principal(request)
    file_id_to_dep_counts = files_controller.check_content_files_for_dependencies(
        principal, data.files
    )

    return success(
        {
            "safe": [
                file_id
                for file_id, dep_count in file_id_to_dep_counts.items()
                if dep_count <= 0
            ],
            "unsafe": [
                file_id
                for file_id, dep_count in file_id_to_dep_counts.items()
                if dep_count > 0
            ],
        }
    )


class _DeleteFilesRequest(Struct, frozen=True):
    files: list[str]


# @router.authorized_route("/content", method=HttpMethod.DELETE)
@delete("/content")
def delete_files(request: Request, data: _DeleteFilesRequest):
    principal: Final = get_principal(request)
    files_controller.delete_content_files(principal, data.files)
    return {"files": data.files}


# @router.authorized_route("/content/tags", method=HttpMethod.GET)
@get("/content/tags")
def get_all_tags(request: Request):
    principal: Final = get_principal(request)
    tags = files_controller.get_all_content_tags(principal)
    return success({"tags": tags})


class _GetUploadStatusRequest(TypedDict):
    ids: ReadOnly[str]


# @router.authorized_route("/content/upload/status", method=HttpMethod.GET)
@get("/content/upload/status")
def get_upload_status(request: Request):
    principal: Final = get_principal(request)
    params = trycast(_GetUploadStatusRequest, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    ids = params["ids"].split(",")

    items = files_controller.get_file_upload_status_codes(principal, ids)

    return success({"items": items})


ROUTES = (
    get_signed_upload_url,
    update_filename,
    add_tag,
    delete_tag,
    update_comment,
    update_content_classification,
    get_all_content,
    get_all_content_subsequent,
    get_single_file,
    check_for_file_dependencies,
    delete_files,
    get_all_tags,
    get_upload_status,
)
