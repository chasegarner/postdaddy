from http import HTTPStatus
from typing import TypedDict, cast

from trycast import trycast  # type: ignore

from api.router import (
    DOMAIN_NAME,
    get_controller,
    PENDING_AUTHORIZATIONS_TABLE_NAME,
    router,
    user_pool,
)
from shared.common_routing import require_verified_email
from shared.principal import Principal, ProxyPrincipal
from shared.reddit.authorization import (
    AuthorizationResponse,
    TemporaryAuthorizationAdapter,
)
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    redirect_found,
    respond,
    success,
)


def _build_user_from_reddit_response(context: RequestContext):
    # Allow this cast because the type has already been checked
    response = cast(AuthorizationResponse, context.query_params)

    user_info = TemporaryAuthorizationAdapter(
        PENDING_AUTHORIZATIONS_TABLE_NAME
    ).get_user_for_record(response)
    if not user_info:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Connection request expired or not found"
        )
    user = user_pool.get_user_via_username(user_info["user_sub"])
    if not user:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found")
    return ProxyPrincipal(
        entity_id=user_info["principal_id"],
        context_id="dummy_context",
        user=user,
        _spoofed=False,
    )


@router.authorized_route("/reddit/connect-account", method=HttpMethod.POST)
@require_verified_email
def stage_reddit_connection(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route(
    "/reddit/interactive/accept-connection",
    method=HttpMethod.GET,
    principal_builder=_build_user_from_reddit_response,
)
def connect_reddit_account(context: RequestContext, principal: Principal):
    response = _validate_reddit_response(context)
    controller = get_controller(principal)
    controller.connect_reddit_account(principal, response)
    return redirect_found(f"https://app.{DOMAIN_NAME}/settings/accounts/reddit")


def _validate_reddit_response(context: RequestContext):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    return cast(AuthorizationResponse, context.query_params)


class _DeleteRedditAccountConnectionRequest(TypedDict):
    username: str


@router.authorized_route("/reddit/account", method=HttpMethod.DELETE)
def delete_reddit_account_connection(context: RequestContext, principal: Principal):
    request = trycast(_DeleteRedditAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller = get_controller(principal)
    controller.delete_reddit_account_connection(principal, request["username"])
    return success({"deleted": request["username"]})


@router.authorized_route("/reddit/context/accounts", method=HttpMethod.GET)
def get_available_reddit_accounts(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    accounts = controller.get_connected_reddit_accounts(principal)
    return respond(HTTPStatus.OK, body=accounts)
