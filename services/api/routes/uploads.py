from http import HTTPStatus
from typing import Final

from litestar import Request, delete, get
from msgspec import Struct

from api.router import controller, get_principal
from shared.reddit.post_model import RedditThirdPartyUploadProvider
from shared.routing import respond, success


class _UploadedContentRequest(Struct, frozen=True):
    service: RedditThirdPartyUploadProvider
    url: str
    post: str
    username: str | None = None


# @router.authorized_route("/upload/data", method=HttpMethod.GET)
@get("/upload/data")
async def get_uploaded_content_data(request: Request, data: _UploadedContentRequest):
    principal: Final = get_principal(request)

    info = controller.get_uploaded_content_data(
        principal,
        data.username,
        data.service,
        data.url,
        data.post,
    )

    if info is None:
        return respond(HTTPStatus.NOT_FOUND, {"status": "not-found", "info": None})

    return success({"info": info})


# @router.authorized_route("/upload/delete", method=HttpMethod.DELETE)
@delete("/upload/delete")
async def delete_uploaded_content(request: Request, data: _UploadedContentRequest):
    principal: Final = get_principal(request)

    controller.delete_uploaded_content(
        principal,
        data.username,
        data.service,
        data.url,
        data.post,
    )

    return success({"deleted": data.url})


ROUTES = (get_uploaded_content_data, delete_uploaded_content)
