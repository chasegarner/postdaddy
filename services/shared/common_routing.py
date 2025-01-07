from collections.abc import Callable
import functools
from http import HTTPStatus
from typing import Any, Final, Literal, ReadOnly, TypedDict
import zoneinfo

from aws_lambda_powertools import Tracer

from shared.cognito import UserNotAuthorizedError, UserRateLimitedError
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, RequestContext, RouteHandler
from shared.settings import UserSettings
from shared.teams import TeamManager
from shared.user import ReadOnlyUserManager, User, UserDoesNotExistError

_PERSONAL_CONTEXT_UUID_STRING: Final = "00000000-0000-0000-0000-000000000000"


tracer: Final = Tracer()


class _SpoofedUser(TypedDict):
    spoofed: ReadOnly[Literal[True]]
    user: ReadOnly[User]
    spoofing_user: ReadOnly[User]


class _NonSpoofedUser(TypedDict):
    spoofed: ReadOnly[Literal[False]]
    user: ReadOnly[User]
    spoofing_user: ReadOnly[None]


AuthorizedUser = _SpoofedUser | _NonSpoofedUser


def _build_authorized_user(
    user_manager: ReadOnlyUserManager, auth_token: str, context: RequestContext
) -> AuthorizedUser:
    try:
        user = user_manager.get_interactive_user(auth_token)
    except UserDoesNotExistError:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "User not found")
    except UserRateLimitedError:
        raise ErrorResponse(
            HTTPStatus.TOO_MANY_REQUESTS,
            "Too many requests in a short window, please try again later",
        )
    except UserNotAuthorizedError:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Token invalid or expired")

    if user.banned:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, "Account is banned")

    if context.headers.get("x-spoof") and user.can_spoof():
        try:
            spoofed_user = user_manager.get_user_by_email_address(
                context.headers["x-spoof"]
            )
        except UserDoesNotExistError:
            raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found.")
        return {"spoofed": True, "user": spoofed_user, "spoofing_user": user}
    return {"spoofed": False, "user": user, "spoofing_user": None}


def _build_principal(
    user_manager: ReadOnlyUserManager,
    _team_manager: TeamManager,
    context: RequestContext,
):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    authorized_user = _build_authorized_user(user_manager, auth_token, context)

    assumed_entity = authorized_user["user"].id
    context_id = _PERSONAL_CONTEXT_UUID_STRING

    return _build_traced_principal(
        assumed_entity, context_id, authorized_user, auth_token
    )


def _build_user_principal(user_manager: ReadOnlyUserManager, context: RequestContext):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    authorized_user = _build_authorized_user(user_manager, auth_token, context)

    return _build_traced_principal(
        authorized_user["user"].id,
        _PERSONAL_CONTEXT_UUID_STRING,
        authorized_user,
        auth_token,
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
        tracer.put_metadata("spoofed", value=True)
        tracer.put_metadata("spoofing_user", authorized_user["spoofing_user"].id)
    else:
        principal = AuthenticatedPrincipal(
            entity_id=assumed_entity,
            context_id=context_id,
            _user=authorized_user["user"],
            _auth_token=auth_token,
        )
        tracer.put_metadata("spoofed", value=False)

    tracer.put_annotation("user", principal.user.id)
    tracer.put_annotation("principal", principal.id)

    return principal


def make_user_principal_builder(user_manager: ReadOnlyUserManager):
    return functools.partial(_build_user_principal, user_manager)


def make_principal_builder(
    user_manager: ReadOnlyUserManager, team_manager: TeamManager
):
    return functools.partial(_build_principal, user_manager, team_manager)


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

        timezone = localzone

        try:
            zoneinfo.ZoneInfo(timezone)
        except zoneinfo.ZoneInfoNotFoundError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    return timezone


def is_admin(principal: AuthenticatedPrincipal):
    return principal.user.admin
