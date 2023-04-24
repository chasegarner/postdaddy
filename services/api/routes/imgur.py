# Rules and flair, real-time loaded stuff...
from http import HTTPStatus
from typing import TypedDict

from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


class _GetImgurPosts(TypedDict, total=False):
    cursor: str


@router.authorized_route("/imgur/posts", method=HttpMethod.GET)
def get_imgur_posts(context: RequestContext, principal: Principal):
    request = trycast(_GetImgurPosts, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")

    controller = get_controller(principal)

    results = controller.get_imgur_posts(principal, request.get("cursor"))

    return success({"posts": results})


class _DeleteImgurPost(TypedDict):
    link: str


@router.authorized_route("/imgur/posts", method=HttpMethod.DELETE)
def delete_imgur_post(context: RequestContext, principal: Principal):
    request = trycast(_DeleteImgurPost, context.body)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing link")

    controller = get_controller(principal)

    delete_succeeded = controller.delete_imgur_post(principal, request["link"])

    if not delete_succeeded:
        raise ErrorResponse(
            HTTPStatus.BAD_GATEWAY, f"Could not delete image from Imgur"
        )

    return success({"deleted": request["link"]})
