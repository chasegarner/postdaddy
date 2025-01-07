from http import HTTPStatus
from typing import ReadOnly, TypedDict
from urllib.parse import quote_plus

from api.router import DOMAIN_NAME, controller, get_app_config, router
from shared.environment import get_application_stage_name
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


@router.authorized_route("/tiktok/connect-account", method=HttpMethod.POST)
def stage_tiktok_connection(_context: RequestContext, principal: Principal):
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    redirect_url = controller.initiate_connect_tiktok_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.route(
    "/tiktok/interactive/accept-connection",
    method=HttpMethod.GET,
)
def connect_tiktok_account(context: RequestContext):
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    config = get_app_config()
    try:
        user = controller.connect_tiktok_account(context.query_params, config["limits"])
    except AuthorizationError as e:
        return redirect_found(
            f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_error={quote_plus(e.reason)}"
        )

    return redirect_found(
        f"https://app.{DOMAIN_NAME}/settings/accounts?tiktok_account={quote_plus(user)}"
    )


class _DeleteTikTokAccountConnectionRequest(TypedDict):
    id: ReadOnly[str]


@router.authorized_route("/tiktok/account/preview", method=HttpMethod.DELETE)
def check_for_pending_posts_before_deleting_connection(
    context: RequestContext, _principal: Principal
):
    request = trycast(_DeleteTikTokAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing id")

    # TODO: Check for scheduled TikTok posts to warn user before disconnecting account
    # number_of_scheduled_posts = controller.get_scheduled_post_count_for_tiktok_account(
    #     principal, request["id"]
    # )
    return success({"scheduled": 0})


@router.authorized_route("/tiktok/account", method=HttpMethod.DELETE)
def delete_tiktok_account_connection(context: RequestContext, principal: Principal):
    if get_application_stage_name() == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    request = trycast(_DeleteTikTokAccountConnectionRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing id")

    controller.delete_tiktok_account_connection(principal, request["id"])
    return success({"deleted": request["id"]})
