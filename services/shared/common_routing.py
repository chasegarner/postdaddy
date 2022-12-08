import functools
from http import HTTPStatus
from typing import Any, Callable, Optional

import pytz

from shared.principal import AuthenticatedPrincipal, Principal, ProxyPrincipal
from shared.routing import ErrorResponse, RequestContext, RouteHandler
from shared.settings import UserSettings
from shared.teams import TeamManager
from shared.user import UserPool


def _build_authorized_user(
    user_pool: UserPool, auth_token: str, context: RequestContext
):
    user = user_pool.get_user(auth_token)
    if not user:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found.")
    if user.can_spoof() and context.headers.get("x-spoof"):
        spoofed_user = user_pool.get_user_via_username(context.headers["x-spoof"])
        if not spoofed_user:
            raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found.")
        return spoofed_user, True
    return user, False


def _build_principal(
    user_pool: UserPool,
    team_manager: TeamManager,
    context: RequestContext,
):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    user, spoofed = _build_authorized_user(user_pool, auth_token, context)
    try:
        assumed_entity = context.headers["x-as"]
    except KeyError:
        assumed_entity = user.id

    if assumed_entity.startswith("t"):
        if not team_manager.is_user_in_team(user.id, assumed_entity):
            # TODO: Make sure that entity_id is a UUID
            raise ErrorResponse(HTTPStatus.FORBIDDEN, "Access denied")
        # TODO: Check that a context is set, and that the user is associated with it
        context_id = context.headers.get("x-context")
        if context_id is None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing context in request")
    else:
        if assumed_entity != user.id:
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")
        context_id = "PERSONAL"

    if spoofed:
        return ProxyPrincipal(
            entity_id=assumed_entity, context_id=context_id, user=user, _spoofed=spoofed
        )

    return AuthenticatedPrincipal(
        entity_id=assumed_entity,
        context_id=context_id,
        user=user,
        _auth_token=auth_token,
    )


def _build_user_principal(user_pool: UserPool, context: RequestContext):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    user, spoofed = _build_authorized_user(user_pool, auth_token, context)

    if spoofed:
        return ProxyPrincipal(
            entity_id=user.id, context_id="PERSONAL", user=user, _spoofed=spoofed
        )

    return AuthenticatedPrincipal(
        entity_id=user.id,
        context_id="PERSONAL",
        user=user,
        _auth_token=auth_token,
    )


def make_user_principal_builder(user_pool: UserPool):
    return functools.partial(_build_user_principal, user_pool)


def make_principal_builder(user_pool: UserPool, team_manager: TeamManager):
    return functools.partial(_build_principal, user_pool, team_manager)


def disallow_spoofer(func: RouteHandler[Principal]):
    def wrapper(context: RequestContext, principal: Principal):
        if principal.spoofed:
            raise ErrorResponse(
                HTTPStatus.FORBIDDEN, "Not allowed to do this as a spoofer"
            )
        return func(context, principal)

    return wrapper


def require_verified_email(
    function_to_wrap: Callable[[RequestContext, Principal], dict[str, Any]]
):
    @functools.wraps(function_to_wrap)
    def wrapper(context: RequestContext, principal: Principal):
        if not principal.user.email_verified:
            raise ErrorResponse(
                HTTPStatus.FORBIDDEN, "You must verify your email address to do that."
            )
        return function_to_wrap(context, principal)

    return wrapper


def resolve_timezone(localzone: Optional[str], settings: UserSettings):
    timezone = settings["timezone"]

    if timezone is None:
        if localzone is None:
            raise ErrorResponse(
                HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
            )
        else:
            timezone = localzone
        try:
            pytz.timezone(timezone)
        except pytz.UnknownTimeZoneError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    return timezone
