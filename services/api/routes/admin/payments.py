from http import HTTPStatus
from typing import Final

from litestar import Request, delete, post, put
from msgspec import Struct

from api.model import SuccessResponse
from api.router import admin_controller, get_principal
from shared.common_routing import is_admin
from shared.routing import ErrorResponse
from shared.subscription import SubscriptionPeriod


class _GrantComplimentarySubscriptionOfferRequest(Struct, frozen=True):
    email: str
    plan: str
    period: SubscriptionPeriod


@post("/admin/subscription/comp/grant", status_code=HTTPStatus.OK)
async def grant_complimentary_subscription_offer(
    request: Request, data: _GrantComplimentarySubscriptionOfferRequest
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (grantee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_grant_complimentary_subscription_offer(
        grantee_email_address, data.plan, data.period
    )

    return SuccessResponse(data=None)


class _RevokeComplimentarySubscriptionOfferRequest(Struct, frozen=True):
    email: str


@delete("/admin/subscription/comp", status_code=HTTPStatus.OK)
async def revoke_complimentary_subscription_offer(
    request: Request,
    data: _RevokeComplimentarySubscriptionOfferRequest,
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (revokee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_revoke_complimentary_subscription_offer(
        revokee_email_address
    )

    return SuccessResponse(data=None)


class _GrantSubscriptionPricingTierLock(Struct, frozen=True):
    email: str
    tier: str


@put("/admin/subscription/tier", status_code=HTTPStatus.OK)
async def grant_pricing_tier_lock(
    request: Request, data: _GrantSubscriptionPricingTierLock
) -> SuccessResponse[None]:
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

    return SuccessResponse(data=None)


class _RevokeSubscriptionPricingTierLock(Struct, frozen=True):
    email: str


@delete("/admin/subscription/tier", status_code=HTTPStatus.OK)
async def revoke_subscription_tier_lock(
    request: Request, data: _RevokeSubscriptionPricingTierLock
) -> SuccessResponse[None]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    if (revokee_email_address := data.email.strip()) == "":
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Email address required")

    admin_controller.admin_remove_user_from_pricing_tier_lock(
        revokee_email_address,
    )

    return SuccessResponse(data=None)


ROUTES = (
    grant_complimentary_subscription_offer,
    revoke_complimentary_subscription_offer,
    grant_pricing_tier_lock,
    revoke_subscription_tier_lock,
)
