from http import HTTPStatus
from typing import Literal, TypedDict

from api.router import admin_controller, controller, router
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.subscription import SubscriptionPeriod
from shared.tc import trycast


class _ConnectServiceAccountRequest(TypedDict):
    type: Literal["indexing", "indexing_sfw"]


def _is_admin(principal: AuthenticatedPrincipal):
    return principal.user.admin


@router.authorized_route(
    "/admin/reddit/connect-service-account",
    method=HttpMethod.POST,
    authorizer=_is_admin,
)
def stage_service_connection(context: RequestContext, _principal: Principal):
    request = trycast(_ConnectServiceAccountRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid account type")

    redirect_url = controller.initiate_connect_service_reddit_account(request["type"])
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route(
    "/admin/reddit/account", method=HttpMethod.DELETE, authorizer=_is_admin
)
def delete_service_reddit_account_connection(
    context: RequestContext, _principal: Principal
):
    request = trycast(_ConnectServiceAccountRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing username")

    controller.delete_service_reddit_account_connection(request["type"])
    return success({"deleted": request["type"]})


@router.authorized_route(
    "/admin/reddit/account", method=HttpMethod.GET, authorizer=_is_admin
)
def get_service_reddit_accounts(_context: RequestContext, _principal: Principal):
    accounts = controller.get_service_reddit_account_names(["indexing", "indexing_sfw"])
    return success({"accounts": accounts})


class _GrantComplimentarySubscriptionOfferRequest(TypedDict):
    email: str
    plan: str
    period: SubscriptionPeriod


@router.authorized_route(
    "/admin/subscription/comp/grant", method=HttpMethod.POST, authorizer=_is_admin
)
def grant_complimentary_subscription_offer(
    context: RequestContext, _principal: AuthenticatedPrincipal
):
    request = trycast(_GrantComplimentarySubscriptionOfferRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

    if (grantee_email_address := request["email"].strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_grant_complimentary_subscription_offer(
        grantee_email_address, request["plan"], request["period"]
    )

    return success()


class _RevokeComplimentarySubscriptionOfferRequest(TypedDict):
    email: str


@router.authorized_route(
    "/admin/subscription/comp", method=HttpMethod.DELETE, authorizer=_is_admin
)
def revoke_complimentary_subscription_offer(
    context: RequestContext, _principal: AuthenticatedPrincipal
):
    request = trycast(_RevokeComplimentarySubscriptionOfferRequest, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

    if (revokee_email_address := request["email"].strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_revoke_complimentary_subscription_offer(
        revokee_email_address
    )

    return success()
