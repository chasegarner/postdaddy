from http import HTTPStatus
from typing import Final, TypedDict
from urllib.parse import quote_plus

from litestar import Request, delete, get, post, put
from litestar.response import Redirect
from msgspec import Struct

from api.model import SuccessResponse
from api.router import DOMAIN_NAME, controller, get_app_config, get_principal
from shared.thirdparty.redgifs.authorizer import AuthorizationError, RedgifsSettings
from shared.types import SocialAccountConnectionUri, SocialAccountDeletionConfirmation


@post("/redgifs/connect-account", status_code=HTTPStatus.ACCEPTED, tags=["RedGIFs"])
async def stage_redgifs_account_connection(
    request: Request,
) -> SuccessResponse[SocialAccountConnectionUri]:
    principal: Final = get_principal(request)
    redirect_url = controller.initiate_connect_redgifs_account(principal)
    return SuccessResponse(data={"redirect_uri": redirect_url})


@get("/redgifs/interactive/accept-connection", tags=["RedGIFs"])
async def connect_redgifs_account(request: Request) -> Redirect:
    config = get_app_config()
    try:
        user = controller.connect_redgifs_account(
            request.query_params, config["limits"]
        )
    except AuthorizationError as e:
        return Redirect(
            f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_error={quote_plus(e.reason)}",
            status_code=HTTPStatus.FOUND,
        )

    return Redirect(
        f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_account={quote_plus(user)}",
        status_code=HTTPStatus.FOUND,
    )


class _DeleteRedgifsAccountConnectionRequest(Struct, frozen=True):
    username: str


@delete("/redgifs/account", status_code=HTTPStatus.OK, tags=["RedGIFs"])
async def delete_redgifs_account_connection(
    request: Request, data: _DeleteRedgifsAccountConnectionRequest
) -> SuccessResponse[SocialAccountDeletionConfirmation]:
    principal: Final = get_principal(request)
    controller.delete_redgifs_account_connection(principal, data.username)
    return SuccessResponse(data={"deleted": data.username})


class RedgifsSettingsResponse(TypedDict):
    settings: RedgifsSettings


@get(
    "/redgifs/account/{username:str}/settings",
    status_code=HTTPStatus.OK,
    tags=["RedGIFs"],
)
async def get_redgifs_account_settings(
    request: Request, username: str
) -> SuccessResponse[RedgifsSettingsResponse]:
    principal: Final = get_principal(request)
    return SuccessResponse(
        data={"settings": controller.get_redgifs_account_settings(principal, username)}
    )


class _LinkRedgifsAccountToSocialAccountsRequest(Struct, frozen=True):
    reddit: list[str] | None = None


@put(
    "/redgifs/account/{username:str}/link", tags=["RedGIFs"], status_code=HTTPStatus.OK
)
async def link_redgifs_account_to_social_accounts(
    request: Request, username: str, data: _LinkRedgifsAccountToSocialAccountsRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    # TODO (PD-349): This is not optimized for many accounts
    if (reddit_accounts := data.reddit) is not None:
        for reddit_account in reddit_accounts:
            controller.link_reddit_and_redgifs_account(
                principal, reddit_account, username
            )

    return SuccessResponse(data=None)


ROUTES = (
    stage_redgifs_account_connection,
    connect_redgifs_account,
    delete_redgifs_account_connection,
    get_redgifs_account_settings,
    link_redgifs_account_to_social_accounts,
)
