from http import HTTPStatus
from typing import TypedDict, cast
from urllib.parse import quote_plus

from api.router import (
    DOMAIN_NAME,
    build_principal_from_account_connection_response,
    get_controller,
    router,
)
from shared.principal import Principal, ProxyPrincipal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    redirect_found,
    respond,
    success,
)
from shared.tc import trycast
from shared.thirdparty.redgifs.authorizer import (
    AuthorizationError,
    RedgifsAuthorizationResponse,
)


@router.authorized_route("/redgifs/connect-account", method=HttpMethod.POST)
def stage_reddit_connection(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_redgifs_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route_non_default(
    "/redgifs/interactive/accept-connection",
    method=HttpMethod.GET,
    principal_builder=build_principal_from_account_connection_response,
)
def connect_reddit_account(context: RequestContext, principal: ProxyPrincipal):
    response = _validate_redgifs_response(context)
    controller = get_controller(principal)
    try:
        user = controller.connect_redgifs_account(principal, response)
    except AuthorizationError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_error={quote_plus(e.reason)}"
        )

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_account={quote_plus(user)}"
    )


def _validate_redgifs_response(context: RequestContext):
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    # TODO: Trycast?
    return cast(RedgifsAuthorizationResponse, context.query_params)


class _DeleteRedgifsAccountConnectionRequest(TypedDict):
    username: str


@router.authorized_route("/redgifs/account", method=HttpMethod.DELETE)
def delete_redgifs_account_connection(context: RequestContext, principal: Principal):
    request = trycast(_DeleteRedgifsAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller = get_controller(principal)
    controller.delete_redgifs_account_connection(principal, request["username"])
    return success({"deleted": request["username"]})


@router.authorized_route("/redgifs/accounts", method=HttpMethod.GET)
def get_available_reddit_accounts(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    accounts = controller.get_connected_redgifs_accounts(principal)
    return success({"accounts": accounts})
