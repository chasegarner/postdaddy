from collections.abc import Callable
import functools
from http import HTTPStatus
from typing import Any, Literal, TypedDict
import uuid

from aws_lambda_powertools import Tracer
import pytz

from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, RequestContext, RouteHandler
from shared.settings import UserSettings
from shared.teams import TeamManager
from shared.user import User, UserPool

tracer = Tracer()


class _SpoofedUser(TypedDict):
    spoofed: Literal[True]
    user: User
    spoofing_user: User


class _NonSpoofedUser(TypedDict):
    spoofed: Literal[False]
    user: User
    spoofing_user: None


AuthorizedUser = _SpoofedUser | _NonSpoofedUser


def _build_authorized_user(
    user_pool: UserPool, auth_token: str, context: RequestContext
) -> AuthorizedUser:
    user = user_pool.get_user(auth_token)
    if not user:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found.")
    if user.can_spoof() and context.headers.get("x-spoof"):
        spoofed_user = user_pool.get_user_via_username(context.headers["x-spoof"])
        if not spoofed_user:
            raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found.")
        return {"spoofed": True, "user": spoofed_user, "spoofing_user": user}
    return {"spoofed": False, "user": user, "spoofing_user": None}


def _build_principal(
    user_pool: UserPool,
    team_manager: TeamManager,
    context: RequestContext,
):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    authorized_user = _build_authorized_user(user_pool, auth_token, context)
    user_id = authorized_user["user"].id
    try:
        assumed_entity = context.headers["x-as"]
    except KeyError:
        assumed_entity = user_id
    else:
        try:
            uuid.UUID(assumed_entity[1:])
        except ValueError:
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")

    if assumed_entity.startswith("t"):
        if not team_manager.is_user_in_team(user_id, assumed_entity):
            raise ErrorResponse(HTTPStatus.FORBIDDEN, "Access denied")
        # TODO (PD-10): Check that a context is set, and that the user is associated with it
        context_id = context.headers.get("x-context")
        if context_id is None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing context in request")
    else:
        if assumed_entity != user_id:
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")
        context_id = "PERSONAL"

    return _build_traced_principal(
        assumed_entity, context_id, authorized_user, auth_token
    )


def _build_user_principal(user_pool: UserPool, context: RequestContext):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    authorized_user = _build_authorized_user(user_pool, auth_token, context)

    return _build_traced_principal(
        authorized_user["user"].id, "PERSONAL", authorized_user, auth_token
    )


def _build_traced_principal(
    assumed_entity: str,
    context_id: str,
    authorized_user: AuthorizedUser,
    auth_token: str,
):
    if authorized_user["spoofed"] is True:  # Required for type inference
        principal = AuthenticatedPrincipal(
            entity_id=assumed_entity,
            context_id=context_id,
            _user=authorized_user["user"],
        )
        tracer.put_metadata("spoofed", True)
        tracer.put_metadata("spoofing_user", authorized_user["spoofing_user"].id)
    else:
        principal = AuthenticatedPrincipal(
            entity_id=assumed_entity,
            context_id=context_id,
            _user=authorized_user["user"],
            _auth_token=auth_token,
        )
        tracer.put_metadata("spoofed", False)

    tracer.put_annotation("user", principal.user_id)
    tracer.put_annotation("principal", principal.id)
    tracer.put_metadata("cognito_sub", principal.user.sub)

    return principal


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
    function_to_wrap: Callable[[RequestContext, AuthenticatedPrincipal], dict[str, Any]]
):
    @functools.wraps(function_to_wrap)
    def wrapper(context: RequestContext, principal: AuthenticatedPrincipal):
        if not principal.user.email_verified:
            raise ErrorResponse(
                HTTPStatus.FORBIDDEN, "You must verify your email address to do that."
            )
        return function_to_wrap(context, principal)

    return wrapper


def resolve_timezone(localzone: str | None, settings: UserSettings):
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
