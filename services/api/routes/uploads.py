from typing import TypedDict

from http import HTTPStatus

from api.router import get_controller, router
from shared.post_model import ThirdPartyUploadProvider
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


class _DeleteUploadedContentRequestBase(TypedDict, total=False):
    username: str


class _DeleteUploadedContentRequest(_DeleteUploadedContentRequestBase):
    service: ThirdPartyUploadProvider
    url: str


@router.authorized_route("/upload/delete", method=HttpMethod.DELETE)
def update_account_information(context: RequestContext, principal: Principal):
    request = trycast(_DeleteUploadedContentRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid delete request")

    controller = get_controller(principal)

    controller.delete_uploaded_content(
        principal, request.get("username"), request["service"], request.get("url")
    )

    return success()
