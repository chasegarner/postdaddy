import hashlib
from http import HTTPStatus
import logging
from typing import cast

from api.context_types import ApplicationContextResponse
from api.router import (
    EMAIL_MARKETING_ENABLED,
    controller,
    crisp_key,
    files_controller,
    router,
    user_operations_controller,
)
from shared.date import now
from shared.environment import get_application_stage_name
from shared.flags import UserFlag
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.simple_hmac import generate_hmac
from shared.util import get_gravitar, now

logger = logging.getLogger(__name__)


@router.authorized_route("/context", method=HttpMethod.GET)
def get_context(_context: RequestContext, principal: AuthenticatedPrincipal):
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
    body: ApplicationContextResponse = {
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

    return respond(
        HTTPStatus.OK,
        body=body,
    )


@router.authorized_route("/context/reddit/post_stats", method=HttpMethod.GET)
def get_reddit_post_stats(_context: RequestContext, principal: AuthenticatedPrincipal):
<<<<<<< Updated upstream
=======
    controller = get_controller(principal)
>>>>>>> Stashed changes
    scheduled_count = controller.get_scheduled_post_count_for_period(
        principal,
        now(),
    )
    return success(
        {
            "post_stats": {
                "scheduled": scheduled_count,
                "failed": controller.get_failed_post_count(principal),
            },
        }
    )


@router.authorized_route("/settings", method=HttpMethod.PUT)
def update_account_settings(context: RequestContext, principal: Principal):
    new_settings = context.body
    if not isinstance(new_settings, dict):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    for name, value in new_settings.items():  # type: ignore
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int | str | bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, str | int | bool], new_settings)
    user_operations_controller.update_settings(principal.user, new_settings)
    return success()


@router.authorized_route("/usage/files", method=HttpMethod.GET)
def get_file_usage(_context: RequestContext, principal: Principal):
    stats = files_controller.get_file_usage_stats(principal)
    return success(
        {
            "stats": stats,
        }
    )


def _make_chat_token(user_id: str):
    return hashlib.sha256(
        f"crisp-{user_id}".encode(), usedforsecurity=False
    ).hexdigest()
