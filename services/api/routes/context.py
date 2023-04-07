import hashlib
from http import HTTPStatus
from typing import cast

from api.context_types import ApplicationContextResponse
from api.controller import TeamController
from api.request import debug_request
from api.router import IN_DEV_STAGE, crisp_key, get_app_config, get_controller, router
from shared.flags import UserFlag
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.simple_hmac import generate_hmac
from shared.util import get_gravitar


@router.authorized_route("/context", method=HttpMethod.GET)
def get_context(_context: RequestContext, principal: AuthenticatedPrincipal):
    controller = get_controller(principal)
    limits_config = get_app_config()["limits"]
    user = principal.user
    accounts = controller.get_connected_reddit_accounts(principal)
    # associations = controller.get_memberships_and_invites(
    #     principal,
    #     user.id if user.email_verified else user.email,
    # )
    subscription = controller.subscription(principal)
    subscription_limits = controller.get_subscription_limits(
        principal, subscription, limits_config
    )
    user_flags = controller.get_user_flags(principal)
    body: ApplicationContextResponse = {
        "user": {
            "name": user.name or "",
            "email": user.email,
            "email_verified": user.email_verified,
            "profile_picture": get_gravitar(user.email),
            # "teams": associations["memberships"],
            # "invites": associations["invites"],
            "settings": controller.get_base_settings(principal),
            "chat": {
                "token": _make_chat_token(user.id),
                "signature": generate_hmac(crisp_key, user.email),
            },
        },
        "context": {
            "reddit": {
                "accounts": accounts,
                "post_stats": {
                    "scheduled": controller.get_current_month_scheduled_post_count(
                        principal
                    ),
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
                "storage_bytes": subscription_limits["storage_bytes"],
            },
        },
    }

    if subscription:
        body["subscription"]["current"] = {
            "plan": subscription.plan,
            "period": subscription.period,
            "billing_date": subscription.billing_date,
            "end_date": subscription.expiry_date,
        }
        if subscription.pricing_tier:
            body["subscription"]["current"]["pricing_tier"] = subscription.pricing_tier

    if not (user_flags & UserFlag.ONBOARDING):
        body["flags"] = ["onboarding"]

    if user.can_spoof():
        body["user"]["spoofer"] = True
    if principal.spoofed:
        body["user"]["spoofed"] = True
    return respond(
        HTTPStatus.OK,
        body=body,
    )


@router.authorized_route("/settings", method=HttpMethod.PUT)
def update_account_settings(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    new_settings = context.body
    if not isinstance(new_settings, dict):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    for name, value in new_settings.items():  # type: ignore
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int, str, bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, str | int | bool], new_settings)
    controller.update_base_settings(principal, new_settings)
    return success()


@router.authorized_route("/debug", method=HttpMethod.PUT)
def update_account_debug(context: RequestContext, principal: Principal):
    if not IN_DEV_STAGE:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    controller = get_controller(principal)
    request = debug_request.validate_debug_request(
        context, isinstance(controller, TeamController)
    )
    if request.subscription is not None:
        # controller.update_subscription_DEBUG(
        #     principal, request.subscription, request.subscription_period
        # )
        pass
    return success()


@router.authorized_route("/usage/files", method=HttpMethod.GET)
def get_file_usage(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    stats = controller.get_file_usage_stats(principal)
    return success(
        {
            "stats": stats,
        }
    )


def _make_chat_token(user_id: str):
    return hashlib.sha256(
        f"crisp-{user_id}".encode(), usedforsecurity=False
    ).hexdigest()
