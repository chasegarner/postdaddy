from http import HTTPStatus
from typing import Literal, TypedDict

from api.router import get_controller, router
from shared.common_routing import require_verified_email
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.tc import trycast


class _BaseUpdateRequest(TypedDict):
    id: str


@router.authorized_route("/content/upload/get-link", method=HttpMethod.GET)
@require_verified_email
def get_signed_upload_url(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    params = controller.get_signed_upload_url_params(principal)
    if params:
        return success({"params": params})
    return respond(HTTPStatus.PAYMENT_REQUIRED, {"status": "limit_exceeded"})


class _UpdateFilenameRequest(_BaseUpdateRequest):
    name: str


def poll_for_file_completion(context: RequestContext, principal: Principal):
    pass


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


class _UpdateTagsRequest(TypedDict):
    content: list[str]
    add: list[str]
    delete: list[str]


@router.authorized_route("/content/update/tags", method=HttpMethod.PUT)
def update_tags(context: RequestContext, principal: Principal):
    request = trycast(_UpdateTagsRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected ids and tags")

    controller = get_controller(principal)
    errors = controller.update_content_tags(
        principal, request["content"], request["add"], request["delete"]
    )

    return success({"success": request["content"], "errors": errors})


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
    nsfw: bool


@router.authorized_route("/content/update/nsfw", method=HttpMethod.PUT)
def update_nsfw_status(context: RequestContext, principal: Principal):
    request = trycast(_UpdateNsfwStatusRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Expected id and nsfw")

    controller = get_controller(principal)
    updated_file = controller.update_content_nsfw_status(
        principal, request["id"], request["nsfw"]
    )

    return success({"file": updated_file})


# @router.authorized_route("/context/update/transforms", method=HttpMethod.PUT)
# def update_content_transforms(context: RequestContext, principal: Principal):
#     pass


class _GetAllContentRequest(TypedDict):
    by: Literal["name", "upload_date", "last_posted"]
    order: Literal["ascending", "descending"]


@router.authorized_route("/content/all", method=HttpMethod.GET)
def get_all_content(context: RequestContext, principal: Principal):
    request = trycast(_GetAllContentRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid sort parameters")

    controller = get_controller(principal)
    all_files_and_cursor = controller.get_all_files(
        principal, request["by"], request["order"] == "ascending"
    )
    return success(
        {
            "files": all_files_and_cursor["files"],
            "cursor": all_files_and_cursor["next_args"],
        }
    )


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
def get_all_tags(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    tags = controller.get_all_content_tags(principal)

    return success({"tags": tags})


class _CreateTagRequest(TypedDict):
    value: str
    color: str


@router.authorized_route("/content/tags", method=HttpMethod.POST)
def create_tag(context: RequestContext, principal: Principal):
    request = trycast(_CreateTagRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing value or color")

    controller = get_controller(principal)

    new_tag = controller.create_content_tag(
        principal, request["value"], request["color"]
    )

    return success({"created": new_tag})


class _GetUploadStatusRequest(TypedDict):
    ids: str


@router.authorized_route("/content/upload/status", method=HttpMethod.GET)
def get_upload_status(context: RequestContext, principal: Principal):
    request = trycast(_GetUploadStatusRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    ids = request["ids"].split(",")

    controller = get_controller(principal)
    items = controller.get_file_upload_status_codes(ids)

    return success({"items": items})
