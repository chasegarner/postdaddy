from http import HTTPStatus
from typing import TYPE_CHECKING, Final, Literal, NotRequired, ReadOnly, TypedDict

from litestar import Request, Response, delete, get, post, put
from msgspec import Struct

from api.controller.files_controller import FilesCursor
from api.model import SuccessResponse
from api.router import files_controller, get_principal
from shared.content.filesystem import ContentClassification, ContentType, FileRecord
from shared.post_model import LifecycleStatus
from shared.routing import ErrorResponse
from shared.tc import trycast

if TYPE_CHECKING:
    from shared.reddit.file_metadata import RedditPostDestinationFilter


class ContentSignedUrlData(TypedDict):
    signature: str
    expire: int
    token: str


class GetSignedUploadUrlSuccessResponse(TypedDict):
    params: ContentSignedUrlData


class GetSignedUploadUrlErrorResponse(TypedDict):
    status: Literal["limit_exceeded"]


# TODO (UC migration): This is too tied to uploadcare
@get("/content/upload", status_code=HTTPStatus.OK, tags=["Content"])
async def get_signed_upload_url(
    request: Request,
) -> (
    SuccessResponse[GetSignedUploadUrlSuccessResponse]
    | Response[GetSignedUploadUrlErrorResponse]
):
    principal: Final = get_principal(request)
    params = files_controller.get_signed_upload_url_params(principal)
    if not params:
        content: GetSignedUploadUrlErrorResponse = {"status": "limit_exceeded"}
        return Response(content, status_code=HTTPStatus.PAYMENT_REQUIRED)
    data: GetSignedUploadUrlSuccessResponse = {
        "params": {
            "expire": params["expire"],
            "signature": params["signature"],
            "token": params["token"],
        }
    }
    return SuccessResponse(data=data)


class UpdateContentFilenameRequest(Struct, frozen=True):
    name: str


class ContentResponse(TypedDict):
    file: FileRecord


@put("/content/{file_id:str}/filename", status_code=HTTPStatus.OK, tags=["Content"])
async def update_content_filename(
    request: Request, file_id: str, data: UpdateContentFilenameRequest
) -> SuccessResponse[ContentResponse]:
    principal: Final = get_principal(request)

    updated_file = files_controller.update_content_filename(
        principal, file_id, data.name
    )

    return SuccessResponse(data={"file": updated_file})


class UpdateContentTagRequest(Struct, frozen=True):
    tag: str


class AddContentTagResponse(TypedDict):
    added: str


@post("/content/{file_id:str}/tags", status_code=HTTPStatus.OK, tags=["Content"])
async def add_content_tag(
    request: Request, file_id: str, data: UpdateContentTagRequest
) -> SuccessResponse[AddContentTagResponse]:
    principal: Final = get_principal(request)
    tag = files_controller.add_tag_to_file(principal, file_id, data.tag)
    return SuccessResponse(data={"added": tag})


class DeleteContentTagResponse(TypedDict):
    deleted: str


@delete("/content/{file_id:str}/tags", status_code=HTTPStatus.OK, tags=["Content"])
async def delete_content_tag(
    request: Request, file_id: str, data: UpdateContentTagRequest
) -> SuccessResponse[DeleteContentTagResponse]:
    principal: Final = get_principal(request)
    tag = files_controller.delete_tag_from_file(
        principal,
        file_id,
        data.tag,
    )
    return SuccessResponse(data={"deleted": tag})


class UpdateContentCommentRequest(Struct, frozen=True):
    comment: str


@put("/content/{file_id:str}/comment", status_code=HTTPStatus.OK, tags=["Content"])
async def update_content_comment(
    request: Request, file_id: str, data: UpdateContentCommentRequest
) -> SuccessResponse[ContentResponse]:
    principal: Final = get_principal(request)
    updated_file = files_controller.update_content_comment(
        principal, file_id, data.comment
    )
    return SuccessResponse(data={"file": updated_file})


class UpdateContentClassificationRequest(Struct, frozen=True):
    classification: ContentClassification


@put(
    "/content/{file_id:str}/classification", status_code=HTTPStatus.OK, tags=["Content"]
)
async def update_content_classification(
    request: Request, file_id: str, data: UpdateContentClassificationRequest
) -> SuccessResponse[ContentResponse]:
    principal: Final = get_principal(request)
    updated_file = files_controller.update_content_classification(
        principal, file_id, data.classification
    )
    return SuccessResponse(data={"file": updated_file})


class _GetAllContentRequest(TypedDict):
    by: ReadOnly[Literal["name", "upload_date", "last_posted"]]
    order: ReadOnly[Literal["ascending", "descending"]]
    tag: ReadOnly[NotRequired[str]]
    classification: ReadOnly[NotRequired[ContentClassification]]
    type: ReadOnly[NotRequired[ContentType]]
    submission_status: ReadOnly[NotRequired[Literal["unused", "used"]]]
    submission_subreddit: ReadOnly[NotRequired[str]]


@get("/content/all")
async def get_all_content(request: Request) -> SuccessResponse[FilesCursor]:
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
    return SuccessResponse(data=all_files_and_cursor)


class _GetAllContentSubsequent(TypedDict):
    next: ReadOnly[str]


@get("/content/all/more")
async def get_all_content_subsequent(request: Request) -> SuccessResponse[FilesCursor]:
    principal: Final = get_principal(request)
    params = trycast(_GetAllContentSubsequent, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid cursor")

    all_files_and_cursor = files_controller.get_all_files_subsequent(
        principal, params["next"]
    )
    return SuccessResponse(data=all_files_and_cursor)


@get("/content/{file_id:str}", status_code=HTTPStatus.OK, tags=["Content"])
async def get_content(
    request: Request, file_id: str
) -> SuccessResponse[ContentResponse]:
    principal: Final = get_principal(request)

    file_info = files_controller.get_single_file(principal, file_id)

    if file_info is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Content not found")

    return SuccessResponse(
        data={
            "file": file_info,
        }
    )


class _CheckFileDependencyRequest(Struct, frozen=True):
    files: list[str]


class FileDependencyResponse(TypedDict):
    safe: list[str]
    unsafe: list[str]


@delete("/content/pre-delete", status_code=HTTPStatus.OK)
async def check_for_file_dependencies(
    request: Request, data: _CheckFileDependencyRequest
) -> SuccessResponse[FileDependencyResponse]:
    principal: Final = get_principal(request)
    file_id_to_dep_counts = files_controller.check_content_files_for_dependencies(
        principal, data.files
    )

    return SuccessResponse(
        data={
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


class DeleteFilesResponse(TypedDict):
    files: list[str]


@delete("/content", status_code=HTTPStatus.OK)
async def delete_files(
    request: Request, data: _DeleteFilesRequest
) -> SuccessResponse[DeleteFilesResponse]:
    principal: Final = get_principal(request)
    files_controller.delete_content_files(principal, data.files)
    return SuccessResponse(data={"files": data.files})


class AllTagsResponse(TypedDict):
    tags: list[str]


@get("/content/tags", status_code=HTTPStatus.OK, tags=["Content"])
async def get_all_content_tags(request: Request) -> SuccessResponse[AllTagsResponse]:
    principal: Final = get_principal(request)
    tags = files_controller.get_all_content_tags(principal)
    return SuccessResponse(data={"tags": tags})


class _GetUploadStatusRequest(TypedDict):
    ids: ReadOnly[str]


class ContentListResponse(TypedDict):
    items: list[FileRecord]


@get("/content/upload/status")
async def get_upload_status(request: Request) -> SuccessResponse[ContentListResponse]:
    principal: Final = get_principal(request)
    params = trycast(_GetUploadStatusRequest, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing content IDs")

    ids = params["ids"].split(",")

    items = files_controller.get_file_upload_status_codes(principal, ids)

    return SuccessResponse(data={"items": items})


ROUTES = (
    get_content,
    get_all_content_tags,
    get_signed_upload_url,
    update_content_filename,
    update_content_comment,
    update_content_classification,
    add_content_tag,
    delete_content_tag,
    get_all_content,
    get_all_content_subsequent,
    check_for_file_dependencies,
    delete_files,
    get_upload_status,
)
