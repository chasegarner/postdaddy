from http import HTTPStatus
from typing import Literal, TypedDict

from api.router import (
    get_controller,
    router,
)
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    respond,
    success,
)
from shared.tc import trycast


class _ConnectServiceAccountRequest(TypedDict):
    type: Literal["indexing", "indexing_sfw"]


def _is_admin(principal: AuthenticatedPrincipal):
    return principal.user.admin


@router.authorized_route(
    "/admin/reddit/connect-service-account",
    method=HttpMethod.POST,
    authorizer=_is_admin,
)
def stage_service_connection(context: RequestContext, principal: Principal):
    request = trycast(_ConnectServiceAccountRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid account type")

    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_service_reddit_account(request["type"])
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route(
    "/admin/reddit/account", method=HttpMethod.DELETE, authorizer=_is_admin
)
def delete_service_reddit_account_connection(
    context: RequestContext, principal: Principal
):
    request = trycast(_ConnectServiceAccountRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller = get_controller(principal)
    controller.delete_reddit_account_connection(principal, request["type"])
    return success({"deleted": request["type"]})
