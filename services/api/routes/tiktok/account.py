from http import HTTPStatus
from typing import Final
from urllib.parse import quote_plus

from litestar import Request, delete, get, post
from litestar.response import Redirect

from api.model import SuccessResponse
from api.router import DOMAIN_NAME, controller, get_app_config, get_principal
from shared.environment import get_application_stage_name
from shared.routing import ErrorResponse
from shared.thirdparty.redgifs.authorizer import AuthorizationError
from shared.types import (
    PendingScheduledPostCount,
    SocialAccountConnectionUri,
    SocialAccountDeletionConfirmation,
)


@post("/tiktok/connect-account", status_code=HTTPStatus.ACCEPTED, tags=["TikTok"])
async def stage_tiktok_account_connection(
    request: Request,
) -> SuccessResponse[SocialAccountConnectionUri]:
    principal: Final = get_principal(request)
    redirect_url = controller.initiate_connect_tiktok_account(principal)
    return SuccessResponse(data={"redirect_uri": redirect_url})


@get("/tiktok/interactive/accept-connection", tags=["TikTok"])
async def connect_tiktok_account(request: Request) -> Redirect:
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    config = get_app_config()
    try:
        # TODO (WSGI): Why are we passing untyped data here?
        user = controller.connect_tiktok_account(request.query_params, config["limits"])
    except AuthorizationError as e:
        return Redirect(
            f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_error={quote_plus(e.reason)}",
            status_code=HTTPStatus.FOUND,
        )

    return Redirect(
        f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_account={quote_plus(user)}",
        status_code=HTTPStatus.FOUND,
    )


@delete("/tiktok/account/{id:str}/preview", status_code=HTTPStatus.OK, tags=["TikTok"])
async def check_for_pending_posts_before_deleting_connection(
    _request: Request,
) -> SuccessResponse[PendingScheduledPostCount]:
    # TODO: Check for scheduled TikTok posts to warn user before disconnecting account
    # number_of_scheduled_posts = controller.get_scheduled_post_count_for_tiktok_account(
    #     principal, request["id"]
    # )
    return SuccessResponse(data={"scheduled": 0})


@delete("/tiktok/account/{id_:str}", status_code=HTTPStatus.OK, tags=["TikTok"])
async def delete_tiktok_account_connection(
    request: Request, id_: str
) -> SuccessResponse[SocialAccountDeletionConfirmation]:
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")

    principal: Final = get_principal(request)

    controller.delete_tiktok_account_connection(principal, id_)
    return SuccessResponse(data={"deleted": id_})


ROUTES = (
    stage_tiktok_account_connection,
    connect_tiktok_account,
    check_for_pending_posts_before_deleting_connection,
    delete_tiktok_account_connection,
)
