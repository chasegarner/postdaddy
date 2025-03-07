from http import HTTPStatus
from typing import Final, Literal

from litestar import Request, delete, get, post
from msgspec import Struct

from api.router import controller, get_principal
from shared.common_routing import is_admin
from shared.routing import ErrorResponse, respond, success


class _ConnectServiceAccountRequest(Struct, frozen=True):
    type: Literal["indexing", "indexing_sfw"]


# @router.authorized_route(
#     "/admin/reddit/connect-service-account",
#     method=HttpMethod.POST,
#     authorizer=is_admin,
# )
@post("/admin/reddit/connect-service-account")
async def stage_service_connection(
    request: Request, data: _ConnectServiceAccountRequest
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    # TODO (Migration): Move to admin controller
    redirect_url = controller.initiate_connect_service_reddit_account(data.type)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


# @router.authorized_route(
#     "/admin/reddit/account", method=HttpMethod.DELETE, authorizer=is_admin
# )
@delete("/admin/reddit/account")
async def delete_service_reddit_account_connection(
    request: Request, data: _ConnectServiceAccountRequest
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    controller.delete_service_reddit_account_connection(data.type)
    return success({"deleted": data.type})


# @router.authorized_route(
#     "/admin/reddit/account", method=HttpMethod.GET, authorizer=is_admin
# )
@get("/admin/reddit/account")
async def get_service_reddit_accounts(request: Request):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    accounts = controller.get_service_reddit_account_names(["indexing", "indexing_sfw"])
    return success({"accounts": accounts})


ROUTES = (
    stage_service_connection,
    delete_service_reddit_account_connection,
    get_service_reddit_accounts,
)
