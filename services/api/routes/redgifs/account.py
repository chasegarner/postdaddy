from http import HTTPStatus
from typing import cast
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
)
from shared.thirdparty.redgifs.authorizer import (
    AccountConnectionError,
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
    except AccountConnectionError as e:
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
