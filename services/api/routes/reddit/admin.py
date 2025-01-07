from http import HTTPStatus
from typing import Literal, ReadOnly, TypedDict

from api.router import admin_controller, controller, router
from shared.common_routing import is_admin
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.subscription import SubscriptionPeriod
from shared.tc import trycast


class _ConnectServiceAccountRequest(TypedDict):
    type: ReadOnly[Literal["indexing", "indexing_sfw"]]


@router.authorized_route(
    "/admin/reddit/connect-service-account",
    method=HttpMethod.POST,
    authorizer=is_admin,
)
def stage_service_connection(context: RequestContext, _principal: Principal):
    request = trycast(_ConnectServiceAccountRequest, context.body)

    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid account type")

    redirect_url = controller.initiate_connect_service_reddit_account(request["type"])
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route(
    "/admin/reddit/account", method=HttpMethod.DELETE, authorizer=is_admin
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
    "/admin/reddit/account", method=HttpMethod.GET, authorizer=is_admin
)
def get_service_reddit_accounts(_context: RequestContext, _principal: Principal):
    accounts = controller.get_service_reddit_account_names(["indexing", "indexing_sfw"])
    return success({"accounts": accounts})


class _GrantComplimentarySubscriptionOfferRequest(TypedDict):
    email: ReadOnly[str]
    plan: ReadOnly[str]
    period: ReadOnly[SubscriptionPeriod]


@router.authorized_route(
    "/admin/subscription/comp/grant", method=HttpMethod.POST, authorizer=is_admin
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
    email: ReadOnly[str]


@router.authorized_route(
    "/admin/subscription/comp", method=HttpMethod.DELETE, authorizer=is_admin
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


class _GrantSubscriptionPricingTierLock(TypedDict):
    email: ReadOnly[str]
    tier: ReadOnly[str]


@router.authorized_route(
    "/admin/subscription/tier", method=HttpMethod.PUT, authorizer=is_admin
)
def grant_pricing_tier_lock(
    context: RequestContext, _principal: AuthenticatedPrincipal
):
    request = trycast(_GrantSubscriptionPricingTierLock, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid grant request")

    if (grantee_email_address := request["email"].strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    if (tier := request["tier"].strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Tier required")

    admin_controller.admin_lock_user_to_pricing_tier(
        grantee_email_address,
        tier,
    )

    return success()


class _RevokeSubscriptionPricingTierLock(TypedDict):
    email: ReadOnly[str]


@router.authorized_route(
    "/admin/subscription/tier", method=HttpMethod.DELETE, authorizer=is_admin
)
def revoke_subscription_tier_lock(
    context: RequestContext, _principal: AuthenticatedPrincipal
):
    request = trycast(_RevokeSubscriptionPricingTierLock, context.body)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid revoke request")

    if (revokee_email_address := request["email"].strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_remove_user_from_pricing_tier_lock(
        revokee_email_address,
    )

    return success()
