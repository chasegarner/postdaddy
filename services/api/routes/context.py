import hashlib
from http import HTTPStatus
import logging
from typing import Final, TypedDict

from litestar import Request, get

from api.context_types import ApplicationContext
from api.model import SuccessResponse
from api.router import (
    EMAIL_MARKETING_ENABLED,
    controller,
    crisp_key,
    files_controller,
    get_principal,
    user_operations_controller,
)
from shared.date import now
from shared.environment import get_application_stage_name
from shared.flags import UserFlag
from shared.simple_hmac import generate_hmac
from shared.usage import UserVisibleFileQuotaInfo
from shared.util import get_gravitar

logger: Final = logging.getLogger(__name__)


@get("/context", status_code=HTTPStatus.OK, tags=["Client Data"])
async def get_application_context(
    request: Request,
) -> SuccessResponse[ApplicationContext]:
    principal: Final = get_principal(request)
    user = principal.user
    # TODO: Combine all of these "get_connected_x_accounts" calls into a single
    # database call to reduce the amount of time making individual db calls
    reddit_accounts = controller.get_connected_reddit_accounts(principal)
    redgifs_accounts = controller.get_connected_redgifs_accounts(principal)
    # associations = controller.get_memberships_and_invites(
    #     principal,
    #     user.id if user.email_verified else user.email,
    # )
    subscription = controller.subscription(principal)
    has_subscription_comp_offer = controller.has_subscription_comp_offer(principal)
    subscription_limits = controller.get_subscription_limits(principal, subscription)
    user_flags = user_operations_controller.get_user_flags(principal.user)
    (
        scheduled_count,
        period_boundaries,
    ) = controller.get_scheduled_post_count_with_period(principal, now())
    body: ApplicationContext = {
        "user": {
            "name": user.name or "",
            "email": user.email,
            "email_verified": user.email_verified,
            "profile_picture": get_gravitar(user.email),
            # "teams": associations["memberships"],
            # "invites": associations["invites"],
            "settings": user_operations_controller.get_settings(principal.user),
            "emails": {
                "product_offers": user.marketing["preferences"]["product_offers"],
                "product_updates": user.marketing["preferences"]["product_updates"],
                "product_feedback": user.marketing["preferences"].get(
                    "product_feedback", False
                ),
            },
            "chat": {
                "token": _make_chat_token(user.id),
                "signature": generate_hmac(crisp_key, user.email),
            },
        },
        "context": {
            "reddit": {
                "accounts": reddit_accounts,
                "post_stats": {
                    "scheduled": scheduled_count,
                    "failed": controller.get_failed_post_count(principal),
                },
            },
        },
        "subscription": {
            "current": None,
            "renewal": subscription.next if subscription else None,
            "limits": {
                "reddit": {
                    "accounts": subscription_limits["reddit_accounts"],
                    "posts": subscription_limits["monthly_posts"],
                },
                "redgifs": {
                    "accounts": subscription_limits["reddit_accounts"],
                },
                "storage_bytes": subscription_limits["storage_bytes"],
            },
            "usage_period": {
                "start": period_boundaries["start_date"],
                "end": period_boundaries["end_date"],
            },
        },
        "features": {
            "email_marketing": EMAIL_MARKETING_ENABLED,
        },
    }

    if redgifs_accounts:
        body["context"]["redgifs"] = {"accounts": redgifs_accounts}

    if subscription:
        body["subscription"]["current"] = {
            "plan": {"value": subscription.plan},
            "period": {"value": subscription.period},
            "billing_date": subscription.billing_date,
            "end_date": subscription.expiry_date,
            "status": subscription.status,
            "capped": subscription.plan == "premium",
        }
        if subscription.pricing_tier:
            body["subscription"]["current"]["pricing_tier"] = subscription.pricing_tier
        if subscription.comp:
            body["subscription"]["current"]["comp"] = True

    if has_subscription_comp_offer:
        body["subscription"]["comp"] = True

    if not (user_flags & UserFlag.ONBOARDING):
        body["flags"] = ["onboarding"]

    if user.can_spoof():
        body["user"]["spoofer"] = True
    if principal.spoofed:
        body["user"]["spoofed"] = True
    if user.admin:
        body["user"]["admin"] = True

    if get_application_stage_name() != "prod":
        body["experiments"] = ["tiktok"]
        tiktok_accounts = controller.get_connected_tiktok_accounts(principal)
        body["context"]["tiktok"] = {"accounts": tiktok_accounts}

    return SuccessResponse(data=body)


class _RedditPostStats(TypedDict):
    scheduled: int
    failed: int


class _GetRedditPostStatsResponse(TypedDict):
    post_stats: _RedditPostStats


@get("/context/reddit/post_stats", status_code=HTTPStatus.OK, tags=["Client Data"])
async def get_reddit_post_stats(
    request: Request,
) -> SuccessResponse[_GetRedditPostStatsResponse]:
    principal: Final = get_principal(request)
    scheduled_count = controller.get_scheduled_post_count_for_period(
        principal,
        now(),
    )
    return SuccessResponse(
        data={
            "post_stats": {
                "scheduled": scheduled_count,
                "failed": controller.get_failed_post_count(principal),
            },
        }
    )


class _GetFileUsageResponse(TypedDict):
    stats: UserVisibleFileQuotaInfo


@get("/context/usage/content", status_code=HTTPStatus.OK, tags=["Client Data"])
async def get_file_usage(request: Request) -> SuccessResponse[_GetFileUsageResponse]:
    principal: Final = get_principal(request)
    stats = files_controller.get_file_usage_stats(principal)
    return SuccessResponse(
        data={
            "stats": stats,
        }
    )


def _make_chat_token(user_id: str):
    return hashlib.sha256(
        f"crisp-{user_id}".encode(), usedforsecurity=False
    ).hexdigest()


ROUTES = (
    get_application_context,
    get_reddit_post_stats,
    get_file_usage,
)
