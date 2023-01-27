from http import HTTPStatus
from typing import Union, cast

from api.controller import TeamController
from api.request import debug_request
from api.router import get_controller, IN_DEV_STAGE, router
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.util import get_gravitar


@router.authorized_route("/context", method=HttpMethod.GET)
def get_context(context: RequestContext, principal: AuthenticatedPrincipal):
    controller = get_controller(principal)
    user = principal.user
    accounts = controller.get_connected_reddit_accounts(principal)
    associations = controller.get_memberships_and_invites(
        principal,
        user.id if user.email_verified else user.email,
    )
    subscription = controller.subscription(principal)
    body = {
        "email": user.email,
        "email_verified": user.email_verified,
        "name": user.name,
        "profile_picture": get_gravitar(user.email),
        "teams": associations["memberships"],
        "invites": associations["invites"],
        "settings": controller.get_base_settings(principal),
        "current_plan_info": {
            "reddit_accounts": accounts,
            "plan_type": subscription.plan,
            "monthly_post_stats": controller.get_current_month_post_stats(principal),
            "file_stats": controller.get_file_usage_stats(principal),
            "reddit_account_connection_limit": subscription.reddit_account_connection_limit,
            "post_failure_count": controller.get_failed_post_count(principal),
            "canceled": subscription.is_canceled(),
            "next_renew_date": subscription.expiry_date,
            "current_price": subscription.price,
            "period": subscription.period,
        },
    }

    if subscription.pricing_tier:
        body["current_plan_info"]["pricing_tier"] = subscription.pricing_tier  # type: ignore

    if user.can_spoof():
        body["spoofer"] = True
    if principal.spoofed:
        body["spoofed"] = True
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
    new_settings = cast(dict[str, Union[str, int, bool]], new_settings)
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
    return respond(HTTPStatus.OK)
