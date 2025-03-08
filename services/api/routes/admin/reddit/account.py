from http import HTTPStatus
from typing import Final, Literal, TypedDict

from litestar import Request, delete, get, post
from msgspec import Struct

from api.model import SuccessResponse
from api.router import controller, get_principal
from shared.common_routing import is_admin
from shared.routing import ErrorResponse
from shared.types import SocialAccountConnectionUri, SocialAccountDeletionConfirmation


class _ConnectServiceAccountRequest(Struct, frozen=True):
    type: Literal["indexing", "indexing_sfw"]


@post("/admin/reddit/connect-service-account", status_code=HTTPStatus.ACCEPTED)
async def stage_service_connection(
    request: Request, data: _ConnectServiceAccountRequest
) -> SuccessResponse[SocialAccountConnectionUri]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    # TODO (Migration): Move to admin controller
    redirect_url = controller.initiate_connect_service_reddit_account(data.type)
    return SuccessResponse(data={"redirect_uri": redirect_url})


@delete("/admin/reddit/account", status_code=HTTPStatus.OK)
async def delete_service_reddit_account_connection(
    request: Request, data: _ConnectServiceAccountRequest
) -> SuccessResponse[SocialAccountDeletionConfirmation]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    controller.delete_service_reddit_account_connection(data.type)
    return SuccessResponse(data={"deleted": data.type})


class GetServiceRedditAccountsResponse(TypedDict):
    accounts: dict[str, str | None]


@get("/admin/reddit/account", status_code=HTTPStatus.OK)
async def get_service_reddit_accounts(
    request: Request,
) -> SuccessResponse[GetServiceRedditAccountsResponse]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    accounts = controller.get_service_reddit_account_names(["indexing", "indexing_sfw"])
    return SuccessResponse(data={"accounts": accounts})


ROUTES = (
    stage_service_connection,
    delete_service_reddit_account_connection,
    get_service_reddit_accounts,
)
