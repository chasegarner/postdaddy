from http import HTTPStatus
from typing import NotRequired, TypedDict
from urllib.parse import quote_plus

from api.router import DOMAIN_NAME, controller, get_app_config, router
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    redirect_found,
    respond,
    success,
)
from shared.tc import trycast
from shared.thirdparty.redgifs.authorizer import AuthorizationError


@router.authorized_route("/redgifs/connect-account", method=HttpMethod.POST)
def stage_redgifs_connection(_context: RequestContext, principal: Principal):
    redirect_url = controller.initiate_connect_redgifs_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.route(
    "/redgifs/interactive/accept-connection",
    method=HttpMethod.GET,
)
def connect_redgifs_account(context: RequestContext):
    config = get_app_config()
    try:
        user = controller.connect_redgifs_account(
            context.query_params, config["limits"]
        )
    except AuthorizationError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_error={quote_plus(e.reason)}"
        )

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/settings/accounts?redgifs_account={quote_plus(user)}"
    )


class _DeleteRedgifsAccountConnectionRequest(TypedDict):
    username: str


@router.authorized_route("/redgifs/account", method=HttpMethod.DELETE)
def delete_redgifs_account_connection(context: RequestContext, principal: Principal):
    request = trycast(_DeleteRedgifsAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller.delete_redgifs_account_connection(principal, request["username"])
    return success({"deleted": request["username"]})


@router.authorized_route("/redgifs/accounts", method=HttpMethod.GET)
def get_available_reddit_accounts(_context: RequestContext, principal: Principal):
    accounts = controller.get_connected_redgifs_accounts(principal)
    return success({"accounts": accounts})


class _GetRedgifsAccountSettingsRequest(TypedDict):
    redgifs: str


@router.authorized_route("/redgifs/account/settings", method=HttpMethod.GET)
def get_redgifs_account_settings(context: RequestContext, principal: Principal):
    request = trycast(_GetRedgifsAccountSettingsRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing Redgifs account")

    return success(
        {
            "settings": controller.get_redgifs_account_settings(
                principal, request["redgifs"]
            )
        }
    )


class _LinkRedgifsAccountToSocialAccountsRequest(TypedDict):
    redgifs: str
    reddit: NotRequired[list[str]]


@router.authorized_route("/redgifs/account/link", method=HttpMethod.PUT)
def link_redgifs_account_to_social_accounts(
    context: RequestContext, principal: Principal
):
    request = trycast(_LinkRedgifsAccountToSocialAccountsRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")

    # TODO (PD-349): This is not optimized for many accounts
    if reddit_accounts := request.get("reddit"):
        for reddit_account in reddit_accounts:
            controller.link_reddit_and_redgifs_account(
                principal, reddit_account, request["redgifs"]
            )

    return success()
