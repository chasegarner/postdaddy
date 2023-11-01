from http import HTTPStatus
from typing import TypedDict, cast
from urllib.parse import quote_plus

from api.router import (
    DOMAIN_NAME,
    build_principal_from_account_connection_response,
    get_app_config,
    get_controller,
    router,
    user_operations_controller,
)
from shared.config import get_reddit_blacklist
from shared.flags import UserFlag
from shared.principal import Principal, ProxyPrincipal
from shared.reddit.authorization import (
    CreateRedditConnectionError,
    RedditAuthorizationResponse,
)
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    redirect_found,
    respond,
    success,
)
from shared.tc import trycast


@router.authorized_route("/reddit/skip-onboard", method=HttpMethod.POST)
def skip_reddit_onboarding(_context: RequestContext, principal: Principal):
    user_operations_controller.set_user_flags(
        principal.user, set_flags=UserFlag.ONBOARDING
    )
    return success()


@router.authorized_route("/reddit/connect-account", method=HttpMethod.POST)
def stage_reddit_connection(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route_non_default(
    "/reddit/interactive/accept-connection",
    method=HttpMethod.GET,
    principal_builder=build_principal_from_account_connection_response,
)
def connect_reddit_account(context: RequestContext, principal: ProxyPrincipal):
    response = _validate_reddit_response(context)
    controller = get_controller(principal)

    if principal.entity_id == "PostDaddy":
        try:
            controller.connect_service_reddit_account(principal.context_id, response)
        except CreateRedditConnectionError as e:
            return redirect_found(
                f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_error={quote_plus(e.reason)}"
            )

        return redirect_found(f"https://app.{DOMAIN_NAME}/admin")

    config = get_app_config()
    try:
        user = controller.connect_reddit_account(
            principal, response, config["limits"], get_reddit_blacklist(config)
        )
    except CreateRedditConnectionError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_error={quote_plus(e.reason)}"
        )

    with user_operations_controller.update_user_flags(principal.user) as flag_data:
        is_first = not (flag_data.flags & UserFlag.ONBOARDING)
        flag_data.flags = flag_data.flags | UserFlag.ONBOARDING

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/?reddit_account={quote_plus(user)}&onboarding=1"
        if is_first
        else f"https://app.{DOMAIN_NAME}/settings/accounts?reddit_account={quote_plus(user)}"
    )


def _validate_reddit_response(context: RequestContext):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    return cast(RedditAuthorizationResponse, context.query_params)


class _DeleteRedditAccountConnectionRequest(TypedDict):
    username: str


@router.authorized_route("/reddit/account/preview", method=HttpMethod.DELETE)
def check_for_pending_posts_before_removing_connection(
    context: RequestContext, principal: Principal
):
    request = trycast(_DeleteRedditAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller = get_controller(principal)
    number_of_scheduled_posts = controller.get_scheduled_post_count_for_account(
        principal, request["username"]
    )
    return success({"scheduled": number_of_scheduled_posts})


@router.authorized_route("/reddit/account", method=HttpMethod.DELETE)
def delete_reddit_account_connection(context: RequestContext, principal: Principal):
    request = trycast(_DeleteRedditAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller = get_controller(principal)
    controller.delete_reddit_account_connection(principal, request["username"])
    return success({"deleted": request["username"]})


@router.authorized_route("/reddit/context/accounts", method=HttpMethod.GET)
def get_available_reddit_accounts(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    accounts = controller.get_connected_reddit_accounts(principal)
    return respond(HTTPStatus.OK, body=accounts)


class _LinkRedgifsToRedditAccountRequest(TypedDict):
    reddit: str
    redgifs: str


@router.authorized_route("/reddit/account/link/redgifs", method=HttpMethod.PUT)
def link_redgifs_account_to_reddit_account(
    context: RequestContext, principal: Principal
):
    request = trycast(_LinkRedgifsToRedditAccountRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")

    controller = get_controller(principal)

    redgifs_account_name = controller.link_reddit_and_redgifs_account(
        principal, request["reddit"], request["redgifs"]
    )

    return success({"linked": redgifs_account_name})


class _UnlinkRedgifsFromRedditAccountRequest(TypedDict):
    reddit: str


@router.authorized_route("/reddit/account/link/redgifs", method=HttpMethod.DELETE)
def unlink_redgifs_account_from_reddit_account(
    context: RequestContext, principal: Principal
):
    request = trycast(_UnlinkRedgifsFromRedditAccountRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")

    controller = get_controller(principal)

    controller.unlink_reddit_and_redgifs_account(principal, request["reddit"])

    return success()


class _GetRedditAccountSettingsRequest(TypedDict):
    reddit: str


@router.authorized_route("/reddit/account/settings", method=HttpMethod.GET)
def get_reddit_account_settings(context: RequestContext, principal: Principal):
    request = trycast(_GetRedditAccountSettingsRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing Reddit account")

    controller = get_controller(principal)

    return success(
        {
            "settings": controller.get_reddit_account_settings(
                principal, request["reddit"]
            )
        }
    )
