from http import HTTPStatus
from typing import Final, TypedDict, cast
from urllib.parse import quote_plus

from litestar import Request, delete, get, post, put
from litestar.response import Redirect

from api.model import SuccessResponse
from api.router import (
    DOMAIN_NAME,
    build_principal_from_account_connection_response,
    controller,
    get_app_config,
    get_principal,
    user_operations_controller,
)
from shared.config import get_reddit_blacklist
from shared.flags import UserFlag
from shared.reddit.authorization import (
    CreateRedditConnectionError,
    RedditAccountSettings,
    RedditAuthorizationResponse,
)
from shared.routing import ErrorResponse
from shared.types import (
    PendingScheduledPostCount,
    SocialAccountConnectionUri,
    SocialAccountDeletionConfirmation,
)


@post("/reddit/connect-account", status_code=HTTPStatus.ACCEPTED, tags=["Reddit"])
async def stage_reddit_account_connection(
    request: Request,
) -> SuccessResponse[SocialAccountConnectionUri]:
    principal: Final = get_principal(request)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return SuccessResponse(data={"redirect_uri": redirect_url})


@get("/reddit/interactive/accept-connection", tags=["Reddit"])
async def connect_reddit_account(request: Request) -> Redirect:
    # TODO (WSGI): Can we use the "data" parameter for this?
    data = _validate_reddit_response(request)

    principal: Final = build_principal_from_account_connection_response(request)

    # TODO (WSGI): Can this be somewhere else?
    if principal.entity_id == "PostDaddy":
        try:
            controller.connect_service_reddit_account(principal.context_id, data)
        except CreateRedditConnectionError as e:
            return Redirect(
                f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_error={quote_plus(e.reason)}",
                status_code=HTTPStatus.FOUND,
            )

        return Redirect(
            f"https://app.{DOMAIN_NAME}/admin", status_code=HTTPStatus.FOUND
        )

    config = get_app_config()
    try:
        user = controller.connect_reddit_account(
            principal, data, config["limits"], get_reddit_blacklist(config)
        )
    except CreateRedditConnectionError as e:
        return Redirect(
            f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_error={quote_plus(e.reason)}",
            status_code=HTTPStatus.FOUND,
        )

    with user_operations_controller.update_user_flags(principal.user) as flag_data:
        is_first = not (flag_data.flags & UserFlag.ONBOARDING)
        flag_data.flags = flag_data.flags | UserFlag.ONBOARDING

    return Redirect(
        (
            f"https://app.{DOMAIN_NAME}/?reddit_account={quote_plus(user)}&onboarding=1"
            if is_first
            else f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_account={quote_plus(user)}"
        ),
        status_code=HTTPStatus.FOUND,
    )


def _validate_reddit_response(request: Request):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in request.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    return cast(RedditAuthorizationResponse, request.query_params)


@delete(
    "/reddit/account/{username:str}/preview", status_code=HTTPStatus.OK, tags=["Reddit"]
)
async def check_for_pending_posts_before_removing_connection(
    request: Request,
    username: str,
) -> SuccessResponse[PendingScheduledPostCount]:
    principal: Final = get_principal(request)

    number_of_scheduled_posts = controller.get_scheduled_post_count_for_reddit_account(
        principal, username
    )
    return SuccessResponse(data={"scheduled": number_of_scheduled_posts})


@delete("/reddit/account/{username:str}", status_code=HTTPStatus.OK, tags=["Reddit"])
async def delete_reddit_account_connection(
    request: Request, username: str
) -> SuccessResponse[SocialAccountDeletionConfirmation]:
    principal: Final = get_principal(request)
    controller.delete_reddit_account_connection(principal, username)
    return SuccessResponse(data={"deleted": username})


class LinkedRedgifsAccountResponse(TypedDict):
    linked: str


@put(
    "/reddit/account/{reddit_username:str}/link/redgifs/account/{redgifs_username:str}",
    tags=["Reddit", "RedGIFs"],
    status_code=HTTPStatus.OK,
)
async def link_redgifs_account_to_reddit_account(
    request: Request,
    reddit_username: str,
    redgifs_username: str,
) -> SuccessResponse[LinkedRedgifsAccountResponse]:
    principal: Final = get_principal(request)
    redgifs_account_name = controller.link_reddit_and_redgifs_account(
        principal, reddit_username, redgifs_username
    )

    return SuccessResponse(data={"linked": redgifs_account_name})


@delete(
    "/reddit/account/{reddit_username:str}/link/redgifs",
    tags=["Reddit"],
    status_code=HTTPStatus.OK,
)
async def unlink_redgifs_account_from_reddit_account(
    request: Request,
    reddit_username: str,
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    controller.unlink_reddit_and_redgifs_account(principal, reddit_username)
    return SuccessResponse()


class RedditAccountSettingsResponse(TypedDict):
    settings: RedditAccountSettings


@get("/reddit/account/{username:str}/settings", tags=["Reddit"])
async def get_reddit_account_settings(
    request: Request, username: str
) -> SuccessResponse[RedditAccountSettingsResponse]:
    principal: Final = get_principal(request)

    return SuccessResponse(
        data={"settings": controller.get_reddit_account_settings(principal, username)}
    )


ROUTES = (
    stage_reddit_account_connection,
    connect_reddit_account,
    check_for_pending_posts_before_removing_connection,
    delete_reddit_account_connection,
    link_redgifs_account_to_reddit_account,
    unlink_redgifs_account_from_reddit_account,
    get_reddit_account_settings,
)
