from http import HTTPStatus
from typing import Final
from urllib.parse import quote_plus

from litestar import Request, delete, get, post

from api.router import DOMAIN_NAME, controller, get_app_config, get_principal
from shared.environment import get_application_stage_name
from shared.routing import ErrorResponse, redirect_found
from shared.thirdparty.redgifs.authorizer import AuthorizationError
from shared.types import (
    PendingScheduledPostCount,
    SocialAccountConnectionUri,
    SocialAccountDeletionConfirmation,
)


@post("/tiktok/connect-account", status_code=HTTPStatus.ACCEPTED, tags=["TikTok"])
async def stage_tiktok_account_connection(
    request: Request,
) -> SocialAccountConnectionUri:
    principal: Final = get_principal(request)
    redirect_url = controller.initiate_connect_tiktok_account(principal)
    return {"redirect_uri": redirect_url}


# @router.route(
#     "/tiktok/interactive/accept-connection",
#     method=HttpMethod.GET,
# )
@get("/tiktok/interactive/accept-connection", tags=["TikTok"])
async def connect_tiktok_account(request: Request):
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    config = get_app_config()
    try:
        # TODO (WSGI): Why are we passing untyped data here?
        user = controller.connect_tiktok_account(request.query_params, config["limits"])
    except AuthorizationError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_error={quote_plus(e.reason)}"
        )

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_account={quote_plus(user)}"
    )


@delete("/tiktok/account/{id:str}/preview", status_code=HTTPStatus.OK, tags=["TikTok"])
async def check_for_pending_posts_before_deleting_connection(
    _request: Request,
) -> PendingScheduledPostCount:
    # TODO: Check for scheduled TikTok posts to warn user before disconnecting account
    # number_of_scheduled_posts = controller.get_scheduled_post_count_for_tiktok_account(
    #     principal, request["id"]
    # )
    return {"scheduled": 0}


@delete("/tiktok/account/{id_:str}", status_code=HTTPStatus.OK, tags=["TikTok"])
async def delete_tiktok_account_connection(
    request: Request, id_: str
) -> SocialAccountDeletionConfirmation:
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")

    principal: Final = get_principal(request)

    controller.delete_tiktok_account_connection(principal, id_)
    return {"deleted": id_}


ROUTES = (
    stage_tiktok_account_connection,
    # connect_tiktok_account,
    check_for_pending_posts_before_deleting_connection,
    delete_tiktok_account_connection,
)
