from http import HTTPStatus
from typing import Final, TypedDict

from litestar import Request, delete, get
from msgspec import Struct

from api.model import SuccessResponse
from api.router import ErrorResponse, controller, get_principal
from shared.reddit.post_model import RedditThirdPartyUploadProvider
from shared.uploads import UserVisibleDeletionData


class _UploadedContentData(Struct, frozen=True):
    service: RedditThirdPartyUploadProvider
    url: str
    post: str
    username: str | None = None


class LinkedThirdPartyContentPostInfo(TypedDict):
    info: UserVisibleDeletionData


@get("/upload/data")
async def get_uploaded_content_data(
    request: Request, query: _UploadedContentData
) -> SuccessResponse[LinkedThirdPartyContentPostInfo]:
    principal: Final = get_principal(request)

    info = controller.get_uploaded_content_data(
        principal,
        query.username,
        query.service,
        query.url,
        query.post,
    )

    if info is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Not found.")

    return SuccessResponse(data={"info": info})


class DeleteExternalContentResponse(TypedDict):
    deleted: str


@delete("/upload/delete", status_code=HTTPStatus.OK)
async def delete_uploaded_content(
    request: Request, data: _UploadedContentData
) -> SuccessResponse[DeleteExternalContentResponse]:
    principal: Final = get_principal(request)

    controller.delete_uploaded_content(
        principal,
        data.username,
        data.service,
        data.url,
        data.post,
    )

    return SuccessResponse(data={"deleted": data.url})


ROUTES = (get_uploaded_content_data, delete_uploaded_content)
