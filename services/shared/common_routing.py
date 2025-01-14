from collections.abc import Callable
import functools
from http import HTTPStatus
import logging
import traceback
from typing import Any, Final, Literal, ReadOnly, TypedDict
import zoneinfo

from aws_lambda_powertools import Tracer
from litestar import Request, Response
from litestar.exceptions import NotFoundException

from shared.cognito import UserNotAuthorizedError, UserRateLimitedError
from shared.error import (
    ConflictError,
    DisallowedOperationError,
    InvalidInputError,
    LimitError,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
    ServiceUnavaliableError,
    ValidationError,
)
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import (
    ErrorResponse,
    RequestContext,
    RouteHandler,
    TypedErrorResponse,
)
from shared.settings import UserSettings
from shared.teams import TeamManager
from shared.types import ApplicationStageName
from shared.user import ReadOnlyUserManager, User, UserDoesNotExistError

_PERSONAL_CONTEXT_UUID_STRING: Final = "00000000-0000-0000-0000-000000000000"


logger: Final = logging.getLogger(__name__)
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
    user_manager: ReadOnlyUserManager, auth_token: str, context: Request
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
    stage: ApplicationStageName,
    context: Request,
):
    if stage in frozenset(["dev", "localstack"]):
        if not (auth_token := context.headers.get("x-auth")):
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Dev header missing")
    else:
        if not (auth_token := context.cookies.get("auth")):
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    authorized_user = _build_authorized_user(user_manager, auth_token, context)

    assumed_entity = authorized_user["user"].id
    context_id = _PERSONAL_CONTEXT_UUID_STRING

    return _build_traced_principal(
        assumed_entity, context_id, authorized_user, auth_token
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


def make_principal_builder(
    user_manager: ReadOnlyUserManager,
    team_manager: TeamManager,
    stage: ApplicationStageName,
):
    return functools.partial(_build_principal, user_manager, team_manager, stage)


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


def _format_exception(exception: Exception):
    return [
        sep
        for line in traceback.format_exception(None, exception, exception.__traceback__)
        for sep in line.rstrip().split("\n")
    ]


def handle_limit_error(request: Request, exc: LimitError):
    response_body: dict[str, str] = {
        "status": "error",
        "error": exc.explanation,
    }
    return Response(
        response_body,
        status_code=HTTPStatus.FORBIDDEN,
    )


def handle_permissions_error(request: Request, exc: PermissionsError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.FORBIDDEN,
    )


def handle_conflict_error(request: Request, exc: ConflictError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.CONFLICT,
    )


def handle_precondition_error(request: Request, exc: PreconditionError):
    # TODO (WGSI): Don't expose precondition failure in prod
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    # if request.scope.get("is_prod") is False:
    response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.INTERNAL_SERVER_ERROR,
    )


def handle_invalid_input_error(request: Request, exc: InvalidInputError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.BAD_REQUEST,
    )


def handle_resource_not_found_error(request: Request, exc: ResourceNotFoundError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.NOT_FOUND,
    )


def handle_disallowed_operation_error(request: Request, exc: DisallowedOperationError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.BAD_REQUEST,
    )


def handle_error_response(request: Request, exc: ErrorResponse):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.message,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=exc.status_code,
    )


def handle_typed_error_response(request: Request, exc: TypedErrorResponse):
    response_body: dict[str, Any] = {"status": "error", "type": exc.error_type}

    if exc.body is not None:
        response_body["error"] = exc.body

    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)

    return Response(response_body, status_code=exc.status_code)


def handle_service_unavailable_error(request: Request, exc: ServiceUnavaliableError):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": exc.reason,
    }
    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.SERVICE_UNAVAILABLE,
    )


def handle_validation_error(request: Request, exc: ValidationError):
    response_body: dict[str, Any] = {"status": "error", "type": "validation"}

    if exc.messages is not None:
        response_body["error"] = exc.messages

    if request.scope.get("is_prod") is False:
        response_body["exception"] = _format_exception(exc)

    return Response(response_body, status_code=HTTPStatus.BAD_REQUEST)


def handle_not_found_exception(request: Request, exc: NotFoundException):
    return Response(
        {"status": "error", "error": "not found"},
        status_code=HTTPStatus.NOT_FOUND,
    )


def handle_generic_exception(request: Request, exc: Exception):
    # TODO (WSGI): This isn't 1:1 with the original implementation
    logger.exception("Unhandled exception")
    is_prod = request.scope.get("is_prod") is True

    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": "An unknown error occurred" if is_prod else "Unhandled exception",
    }
    if not is_prod:
        response_body["exception"] = _format_exception(exc)
    return Response(
        response_body,
        status_code=HTTPStatus.INTERNAL_SERVER_ERROR,
    )


EXCEPTION_HANDLERS = {
    LimitError: handle_limit_error,
    PermissionsError: handle_permissions_error,
    ConflictError: handle_conflict_error,
    PreconditionError: handle_precondition_error,
    InvalidInputError: handle_invalid_input_error,
    ResourceNotFoundError: handle_resource_not_found_error,
    DisallowedOperationError: handle_disallowed_operation_error,
    ErrorResponse: handle_error_response,
    TypedErrorResponse: handle_typed_error_response,
    ValidationError: handle_validation_error,
    ServiceUnavaliableError: handle_service_unavailable_error,
    NotFoundException: handle_not_found_exception,
    Exception: handle_generic_exception,
}
