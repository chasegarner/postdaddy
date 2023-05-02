from http import HTTPStatus
from typing import TypedDict, cast
from urllib.parse import quote_plus

from api.router import (
    DOMAIN_NAME,
    PENDING_AUTHORIZATIONS_TABLE_NAME,
    get_app_config,
    get_controller,
    router,
)
from shared.config import get_reddit_blacklist
from shared.dynamo import DynamoAdapter
from shared.flags import UserFlag
from shared.oauth import OauthAccountConnectionAdapter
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


def _build_user_from_reddit_response(context: RequestContext):
    # Allow this cast because the type has already been checked
    response = cast(RedditAuthorizationResponse, context.query_params)

    user_info = OauthAccountConnectionAdapter(
        DynamoAdapter(PENDING_AUTHORIZATIONS_TABLE_NAME)
    ).get_principal_for_auth_id(response["state"])
    if not user_info:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Connection request expired or not found"
        )
    return ProxyPrincipal(
        entity_id=user_info["entity_id"],
        context_id="dummy_context",
        _user_id=user_info["user_id"],
    )


@router.authorized_route("/reddit/skip-onboard", method=HttpMethod.POST)
def skip_reddit_onboarding(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    controller.set_user_flags(principal, set_flags=UserFlag.ONBOARDING)
    return success()


@router.authorized_route("/reddit/connect-account", method=HttpMethod.POST)
def stage_reddit_connection(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route_non_default(
    "/reddit/interactive/accept-connection",
    method=HttpMethod.GET,
    principal_builder=_build_user_from_reddit_response,
)
def connect_reddit_account(context: RequestContext, principal: ProxyPrincipal):
    response = _validate_reddit_response(context)
    controller = get_controller(principal)
    config = get_app_config()
    try:
        user = controller.connect_reddit_account(
            principal, response, config["limits"], get_reddit_blacklist(config)
        )
    except CreateRedditConnectionError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts/reddit?reddit_error={quote_plus(e.reason)}"
        )

    with controller.update_user_flags(principal) as flag_data:
        is_first = not (flag_data.flags & UserFlag.ONBOARDING)
        flag_data.flags = flag_data.flags | UserFlag.ONBOARDING

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/?reddit_account={quote_plus(user)}"
        if is_first
        else f"https://app.{DOMAIN_NAME}/settings/accounts/reddit?reddit_account={quote_plus(user)}"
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
