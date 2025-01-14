from http import HTTPStatus
from typing import Final, Literal

from litestar import Request, delete, get, post, put
from msgspec import Struct

from api.router import admin_controller, controller, get_principal
from shared.common_routing import is_admin
from shared.routing import ErrorResponse, respond, success
from shared.subscription import SubscriptionPeriod


class _ConnectServiceAccountRequest(Struct, frozen=True):
    type: Literal["indexing", "indexing_sfw"]


# @router.authorized_route(
#     "/admin/reddit/connect-service-account",
#     method=HttpMethod.POST,
#     authorizer=is_admin,
# )
@post("/admin/reddit/connect-service-account")
def stage_service_connection(request: Request, data: _ConnectServiceAccountRequest):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    redirect_url = controller.initiate_connect_service_reddit_account(data.type)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


# @router.authorized_route(
#     "/admin/reddit/account", method=HttpMethod.DELETE, authorizer=is_admin
# )
@delete("/admin/reddit/account")
def delete_service_reddit_account_connection(
    request: Request, data: _ConnectServiceAccountRequest
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    controller.delete_service_reddit_account_connection(data.type)
    return success({"deleted": data.type})


# @router.authorized_route(
#     "/admin/reddit/account", method=HttpMethod.GET, authorizer=is_admin
# )
@get("/admin/reddit/account")
def get_service_reddit_accounts(request: Request):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    accounts = controller.get_service_reddit_account_names(["indexing", "indexing_sfw"])
    return success({"accounts": accounts})


class _GrantComplimentarySubscriptionOfferRequest(Struct, frozen=True):
    email: str
    plan: str
    period: SubscriptionPeriod


# @router.authorized_route(
#     "/admin/subscription/comp/grant", method=HttpMethod.POST, authorizer=is_admin
# )
@post("/admin/subscription/comp/grant")
def grant_complimentary_subscription_offer(
    request: Request, data: _GrantComplimentarySubscriptionOfferRequest
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (grantee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_grant_complimentary_subscription_offer(
        grantee_email_address, data.plan, data.period
    )

    return success()


class _RevokeComplimentarySubscriptionOfferRequest(Struct, frozen=True):
    email: str


# @router.authorized_route(
#     "/admin/subscription/comp", method=HttpMethod.DELETE, authorizer=is_admin
# )
@delete("/admin/subscription/comp")
def revoke_complimentary_subscription_offer(
    request: Request,
    data: _RevokeComplimentarySubscriptionOfferRequest,
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (revokee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_revoke_complimentary_subscription_offer(
        revokee_email_address
    )

    return success()


class _GrantSubscriptionPricingTierLock(Struct, frozen=True):
    email: str
    tier: str


# @router.authorized_route(
#     "/admin/subscription/tier", method=HttpMethod.PUT, authorizer=is_admin
# )
@put("/admin/subscription/tier")
def grant_pricing_tier_lock(request: Request, data: _GrantSubscriptionPricingTierLock):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (grantee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    if (tier := data.tier.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Tier required")

    admin_controller.admin_lock_user_to_pricing_tier(
        grantee_email_address,
        tier,
    )

    return success()


class _RevokeSubscriptionPricingTierLock(Struct, frozen=True):
    email: str


# @router.authorized_route(
#     "/admin/subscription/tier", method=HttpMethod.DELETE, authorizer=is_admin
# )
@delete("/admin/subscription/tier")
def revoke_subscription_tier_lock(
    request: Request, data: _RevokeSubscriptionPricingTierLock
):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (revokee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_remove_user_from_pricing_tier_lock(
        revokee_email_address,
    )

    return success()


ROUTES = (
    stage_service_connection,
    delete_service_reddit_account_connection,
    get_service_reddit_accounts,
    grant_complimentary_subscription_offer,
    revoke_complimentary_subscription_offer,
    grant_pricing_tier_lock,
    revoke_subscription_tier_lock,
)
