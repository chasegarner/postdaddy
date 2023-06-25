from http import HTTPStatus
from typing import Literal, TypedDict

from api.router import (
    get_controller,
    router,
)
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    respond,
)
from shared.tc import trycast


class _ConnectServiceAccountRequest(TypedDict):
    type: Literal["indexing", "indexing_sfw"]


@router.authorized_route(
    "/admin/reddit/connect-service-account", method=HttpMethod.POST
)
def connect_service_account(context: RequestContext, principal: Principal):
    request = trycast(_ConnectServiceAccountRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid account type")

    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})
