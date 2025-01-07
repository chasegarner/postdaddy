from http import HTTPStatus
from typing import NotRequired, ReadOnly, TypedDict

from api.router import controller, router
from shared.principal import Principal
from shared.reddit.post_model import RedditThirdPartyUploadProvider
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.tc import trycast


class _DeleteUploadedContentRequest(TypedDict):
    service: ReadOnly[RedditThirdPartyUploadProvider]
    url: ReadOnly[str]
    post: ReadOnly[str]
    username: ReadOnly[NotRequired[str]]


@router.authorized_route("/upload/data", method=HttpMethod.GET)
def get_uploaded_content_data(context: RequestContext, principal: Principal):
    request = trycast(_DeleteUploadedContentRequest, context.query_params)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid content request")

    info = controller.get_uploaded_content_data(
        principal,
        request.get("username"),
        request["service"],
        request["url"],
        request["post"],
    )

    if info is None:
        return respond(HTTPStatus.NOT_FOUND, {"status": "not-found", "info": None})

    return success({"info": info})


@router.authorized_route("/upload/delete", method=HttpMethod.DELETE)
def delete_uploaded_content(context: RequestContext, principal: Principal):
    request = trycast(_DeleteUploadedContentRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid delete request")

    controller.delete_uploaded_content(
        principal,
        request.get("username"),
        request["service"],
        request["url"],
        request["post"],
    )

    return success({"deleted": request["url"]})
