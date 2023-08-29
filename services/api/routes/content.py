from http import HTTPStatus
from typing import Literal, NotRequired, TypedDict

from api.router import get_app_config, get_controller, router
from shared.content.filesystem import ContentClassification, ContentType
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.reddit.file_metadata import RedditPostDestinationFilter
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.tc import trycast


class _BaseUpdateRequest(TypedDict):
    id: str


@router.authorized_route("/content/upload/get-link", method=HttpMethod.GET)
def get_signed_upload_url(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    params = controller.get_signed_upload_url_params(
        principal, get_app_config()["limits"]
    )
    if params:
        return success({"params": params})
    return respond(HTTPStatus.PAYMENT_REQUIRED, {"status": "limit_exceeded"})


class _UpdateFilenameRequest(_BaseUpdateRequest):
    name: str


@router.authorized_route("/content/update/filename", method=HttpMethod.PUT)
def update_filename(context: RequestContext, principal: Principal):
    request = trycast(_UpdateFilenameRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected id and filename")

    controller = get_controller(principal)
    updated_file = controller.update_content_filename(
        principal, request["id"], request["name"]
    )

    return success({"file": updated_file})


class _UpdateTagRequest(_BaseUpdateRequest):
    tag: str


@router.authorized_route("/content/update/tags", method=HttpMethod.POST)
def add_tag(context: RequestContext, principal: Principal):
    request = trycast(_UpdateTagRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected ids and tags")

    controller = get_controller(principal)
    tag = controller.add_tag_to_file(principal, request["id"], request["tag"])

    return success({"added": tag})


@router.authorized_route("/content/update/tags", method=HttpMethod.DELETE)
def delete_tag(context: RequestContext, principal: Principal):
    request = trycast(_UpdateTagRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected ids and tags")

    controller = get_controller(principal)
    tag = controller.delete_tag_from_file(principal, request["id"], request["tag"])

    return success({"deleted": tag})


class _UpdateCommentRequest(_BaseUpdateRequest):
    comment: str


@router.authorized_route("/content/update/comment", method=HttpMethod.PUT)
def update_comment(context: RequestContext, principal: Principal):
    request = trycast(_UpdateCommentRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected id and comment")

    controller = get_controller(principal)
    updated_file = controller.update_content_comment(
        principal, request["id"], request["comment"]
    )

    return success({"file": updated_file})


class _UpdateNsfwStatusRequest(_BaseUpdateRequest):
    classification: ContentClassification


@router.authorized_route("/content/update/classification", method=HttpMethod.PUT)
def update_content_classification(context: RequestContext, principal: Principal):
    request = trycast(_UpdateNsfwStatusRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected id and classification")

    controller = get_controller(principal)
    updated_file = controller.update_content_classification(
        principal, request["id"], request["classification"]
    )

    return success({"file": updated_file})


# @router.authorized_route("/context/update/transforms", method=HttpMethod.PUT)
# def update_content_transforms(context: RequestContext, principal: Principal):
#     pass


class _GetAllContentRequest(TypedDict):
    by: Literal["name", "upload_date", "last_posted"]
    order: Literal["ascending", "descending"]
    tag: NotRequired[str]
    classification: NotRequired[ContentClassification]
    type: NotRequired[ContentType]
    submission_status: NotRequired[Literal["unused", "used"]]
    submission_subreddit: NotRequired[str]


@router.authorized_route("/content/all", method=HttpMethod.GET)
def get_all_content(context: RequestContext, principal: Principal):
    request = trycast(_GetAllContentRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid sort parameters")

    if submission_status := request.get("submission_status"):
        subreddit_filter: RedditPostDestinationFilter | None = {  # type: ignore
            "status": "unused"
            if submission_status == "unused"
            else [
                LifecycleStatus.ATTENTION,
                LifecycleStatus.COMPLETED,
                LifecycleStatus.SCHEDULED,
            ],
            "subreddit": request.get("submission_subreddit"),
        }
    else:
        subreddit_filter = None

    controller = get_controller(principal)
    all_files_and_cursor = controller.get_all_files(
        principal,
        sort_by=request["by"],
        ascending=request["order"] == "ascending",
        tag=request.get("tag"),
        content_type=request.get("type"),
        content_classification=request.get("classification"),
        subreddit_filter=subreddit_filter,
    )
    return success(all_files_and_cursor)


class _GetAllContentSubsequent(TypedDict):
    next: str


@router.authorized_route("/content/all/more", method=HttpMethod.GET)
def get_all_content_subsequent(context: RequestContext, principal: Principal):
    request = trycast(_GetAllContentSubsequent, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid cursor")

    controller = get_controller(principal)
    all_files_and_cursor = controller.get_all_files_subsequent(
        principal, request["next"]
    )
    return success(all_files_and_cursor)


class _GetContentRequest(TypedDict):
    id: str


@router.authorized_route("/content", method=HttpMethod.GET)
def get_single_file(context: RequestContext, principal: Principal):
    request = trycast(_GetContentRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content ID")

    controller = get_controller(principal)
    file_info = controller.get_single_file(principal, request["id"])

    if file_info is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Content not found")

    return success(
        {
            "file": file_info,
        }
    )


class _CheckFileDependencyRequest(TypedDict):
    files: list[str]


@router.authorized_route("/content/pre-delete", method=HttpMethod.DELETE)
def check_for_file_dependencies(context: RequestContext, principal: Principal):
    request = trycast(_CheckFileDependencyRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    controller = get_controller(principal)
    file_id_to_dep_counts = controller.check_content_files_for_dependencies(
        principal, request["files"]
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


class _DeleteFilesRequest(TypedDict):
    files: list[str]


@router.authorized_route("/content", method=HttpMethod.DELETE)
def delete_files(context: RequestContext, principal: Principal):
    request = trycast(_DeleteFilesRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    controller = get_controller(principal)
    controller.delete_content_files(principal, request["files"])

    return success({"files": request["files"]})


@router.authorized_route("/content/tags", method=HttpMethod.GET)
def get_all_tags(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    tags = controller.get_all_content_tags(principal)

    return success({"tags": tags})


class _GetUploadStatusRequest(TypedDict):
    ids: str


@router.authorized_route("/content/upload/status", method=HttpMethod.GET)
def get_upload_status(context: RequestContext, principal: Principal):
    request = trycast(_GetUploadStatusRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    ids = request["ids"].split(",")

    controller = get_controller(principal)
    items = controller.get_file_upload_status_codes(principal, ids)

    return success({"items": items})
