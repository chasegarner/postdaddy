import base64
from collections.abc import Callable, Mapping
import contextlib
from dataclasses import KW_ONLY, dataclass
from decimal import Decimal
from enum import StrEnum
from http import HTTPStatus
import json
import logging
import traceback
from typing import Any, Final, Generic, NamedTuple, TypeVar, cast, overload

from shared.aws.lambda_types import LambdaApiGatewayEvent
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

SECONDS_IN_A_MONTH: Final = 2_628_288


class AuthSpot(StrEnum):
    HEADER = "header"
    COOKIE = "cookie"


class AuthenticationSource:
    source: AuthSpot
    name: str


class HttpMethod(StrEnum):
    GET = "GET"
    PUT = "PUT"
    POST = "POST"
    DELETE = "DELETE"
    PATCH = "PATCH"
    OPTIONS = "OPTIONS"


class ErrorResponse(Exception):
    def __init__(
        self,
        status_code: HTTPStatus,
        message: str,
        exception: Exception | None = None,
        *args: object,
        **kwargs: object,
    ) -> None:
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.message = message
        self.exception = exception


class TypedErrorResponse(Exception):
    def __init__(
        self,
        status_code: HTTPStatus,
        error_type: str,
        body: dict[str, Any] | None = None,
        *args: object,
        **kwargs: object,
    ) -> None:
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.error_type = error_type
        self.body = body


@dataclass(frozen=True)
class Cookie:
    # SameSite is hardcoded since variation is not required for this use case.
    value: str
    domain: str
    _: KW_ONLY
    http_only: bool = True
    max_age: int | None = SECONDS_IN_A_MONTH
    path: str | None = None
    secure: bool = True

    def as_string(self, cookie_name: str):
        http_only = "HttpOnly;" if self.http_only else ""
        max_age = f"Max-Age={self.max_age};" if self.max_age is not None else ""
        path = f"Path={self.path};" if self.path is not None else ""
        secure = "Secure;" if self.secure else ""
        return f"{cookie_name}={self.value};{http_only}SameSite=Lax;{max_age}{secure}{path}Domain={self.domain};"


_T = TypeVar("_T")
_VT_co = TypeVar("_VT_co", covariant=True)


# ruff: noqa: PYI063
class CaseInsensitiveStringMapping(Mapping[str, _VT_co], Generic[_VT_co]):
    def __init__(self, raw_headers: dict[str, _VT_co]):
        self._raw_headers = {key.lower(): value for key, value in raw_headers.items()}

    def __contains__(self, key: object):
        if isinstance(key, str):
            return key.lower() in self._raw_headers
        return False

    def __getitem__(self, key: str):
        return self._raw_headers[key.lower()]

    def __iter__(self):
        return self._raw_headers.__iter__()

    def __len__(self):
        return len(self._raw_headers)

    def __str__(self):
        return str(self._raw_headers.items())

    @overload
    def get(self, __key: str) -> None | _VT_co: ...

    @overload
    def get(self, __key: str, default: None | _T) -> _VT_co | _T: ...

    def get(self, key: str, default: _T | None = None) -> _VT_co | _T | None:
        try:
            return self[key]
        except KeyError:
            return default

    def items(self):
        return self._raw_headers.items()

    def keys(self):
        return self._raw_headers.keys()

    def values(self):
        return self._raw_headers.values()


class RequestContext(NamedTuple):
    path: str
    method: HttpMethod
    query_params: CaseInsensitiveStringMapping[str]
    body: Any
    cookies: CaseInsensitiveStringMapping[str]
    headers: CaseInsensitiveStringMapping[str]
    raw_body: str
    is_body_form_data: bool
    ip: str
    user_agent: str


PrincipalType = TypeVar("PrincipalType")
OtherPrincipalType = TypeVar("OtherPrincipalType")


PrincipalBuilder = Callable[[RequestContext], PrincipalType]
PublicRouteHandler = Callable[[RequestContext], Mapping[str, Any]]
RouteHandler = Callable[[RequestContext, PrincipalType], Mapping[str, Any]]


class RouteOptions(NamedTuple):
    entry: RouteHandler[Any]
    user_resolver: PrincipalBuilder[Any] | None
    authorizer: Callable[[Any], bool] | None


PublicRoutes = dict[str, dict[HttpMethod, PublicRouteHandler]]
Routes = dict[str, dict[HttpMethod, RouteOptions]]
RequestValidator = Callable[[RequestContext], tuple[bool, str]]


logger: Final = logging.getLogger(__name__)


class Router:
    def __init__(
        self,
        *,
        request_validator: RequestValidator | None = None,
        development: bool = False,
        handle_exceptions: bool = True,
    ):
        self._is_dev = development
        self._handle_exceptions = handle_exceptions
        self._public_routes: PublicRoutes = {}
        self._request_validator = request_validator

    def run(self, event: LambdaApiGatewayEvent):
        if is_cors_request(event):
            return respond(HTTPStatus.OK)

        logger.info(
            "Received %s request to %s",
            event["requestContext"]["http"]["method"],
            event["rawPath"],
        )

        try:
            context = build_request_context(event, is_dev_stage=self._is_dev)
        except ErrorResponse as e:
            return _respond_with_basic_error(
                e.status_code,
                e.message,
                exception=e.exception,
                show_exception=self._is_dev,
            )
        except Exception as e:
            logger.exception("Unhandled exception while building request context")
            if self._is_dev:
                return _respond_with_basic_error(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    "Unhandled exception",
                    exception=e,
                    show_exception=self._is_dev,
                )
            else:
                raise

        if self._request_validator:
            success, reason = self._request_validator(context)

            if not success:
                return _respond_with_basic_error(
                    HTTPStatus.BAD_REQUEST, reason, show_exception=self._is_dev
                )

        return self._run_route(context, event=event if self._is_dev else None)

    def _run_route(
        self, context: RequestContext, *, event: LambdaApiGatewayEvent | None = None
    ):
        try:
            public_handler = self._public_routes[context.path][context.method]
        except KeyError:
            return respond(HTTPStatus.NOT_FOUND, body=event if event else {})
        else:
            logger.info("Handling route: %s %s", context.method, context.path)
            if self._handle_exceptions:
                response = handle_known_exceptions(
                    lambda: public_handler(context), is_dev=self._is_dev
                )
            else:
                response = public_handler(context)

        return response

    def route(self, route: str, *, method: HttpMethod):
        def decorator(f: PublicRouteHandler):
            if self._public_routes.get(route) is None:
                self._public_routes[route] = {}
            self._public_routes[route][method] = f
            return f

        return decorator


class PrincipalRouter(Router, Generic[PrincipalType]):
    def __init__(
        self,
        default_principal_builder: PrincipalBuilder[PrincipalType],
        *,
        request_validator: RequestValidator | None = None,
        development: bool = False,
    ):
        super().__init__(request_validator=request_validator, development=development)
        self._authenticated_routes: Routes = {}
        self._principal_builder = default_principal_builder

    def _run_route(
        self, context: RequestContext, *, event: LambdaApiGatewayEvent | None = None
    ):
        try:
            handler_function = self._authenticated_routes[context.path][context.method]
        except KeyError:
            return super()._run_route(context, event=event)

        logger.info("Handling route: %s %s", context.method, context.path)

        try:
            principal = (
                handler_function.user_resolver(context)
                if handler_function.user_resolver is not None
                else self._principal_builder(context)
            )
        except ErrorResponse as e:
            return _respond_with_basic_error(
                e.status_code, e.message, exception=e, show_exception=self._is_dev
            )

        if handler_function.authorizer and not handler_function.authorizer(principal):
            return super()._run_route(context, event=event)

        if self._handle_exceptions:
            response = handle_known_exceptions(
                lambda: handler_function.entry(context, principal), is_dev=self._is_dev
            )
        else:
            response = handler_function.entry(context, principal)

        return response

    def authorized_route(
        self,
        route: str,
        *,
        method: HttpMethod,
        authorizer: Callable[[PrincipalType], bool] | None = None,
    ):
        def decorator(f: RouteHandler[PrincipalType]):
            if self._authenticated_routes.get(route) is None:
                self._authenticated_routes[route] = {}
            with contextlib.suppress(KeyError):
                existing_route = self._authenticated_routes[route][method]
                if existing_route:
                    error_message = f"Route {route} already exists for method {method}"
                    raise PreconditionError(error_message)
            self._authenticated_routes[route][method] = RouteOptions(
                cast(Any, f), None, cast(Any, authorizer)
            )
            return f

        return decorator

    def authorized_route_non_default(
        self,
        route: str,
        *,
        method: HttpMethod,
        principal_builder: PrincipalBuilder[OtherPrincipalType],
        authorizer: Callable[[OtherPrincipalType], bool] | None = None,
    ):
        def decorator(f: RouteHandler[OtherPrincipalType]):
            if self._authenticated_routes.get(route) is None:
                self._authenticated_routes[route] = {}
            with contextlib.suppress(KeyError):
                existing_route = self._authenticated_routes[route][method]
                if existing_route:
                    error_message = f"Route {route} already exists for method {method}"
                    raise PreconditionError(error_message)
            self._authenticated_routes[route][method] = RouteOptions(
                cast(Any, f), principal_builder, cast(Any, authorizer)
            )
            return f

        return decorator


def handle_known_exceptions(func: Callable[[], Mapping[str, Any]], *, is_dev: bool):
    try:
        return func()
    except LimitError as e:
        return _respond_with_basic_error(
            HTTPStatus.FORBIDDEN, e.explanation, show_exception=False
        )
    except PermissionsError as e:
        return _respond_with_basic_error(
            HTTPStatus.FORBIDDEN, e.reason, exception=e, show_exception=is_dev
        )
    except ConflictError as e:
        return _respond_with_basic_error(
            HTTPStatus.CONFLICT,
            e.reason,
            exception=e,
            show_exception=is_dev,
        )
    except PreconditionError as e:
        # TODO: Alert/metric on this error
        return _respond_with_basic_error(
            HTTPStatus.INTERNAL_SERVER_ERROR, e.reason, show_exception=is_dev
        )
    except InvalidInputError as e:
        return _respond_with_basic_error(
            HTTPStatus.BAD_REQUEST, e.reason, show_exception=is_dev
        )
    except ResourceNotFoundError as e:
        return _respond_with_basic_error(
            HTTPStatus.NOT_FOUND, e.reason, show_exception=is_dev
        )
    except DisallowedOperationError as e:
        return _respond_with_basic_error(
            HTTPStatus.BAD_REQUEST, e.reason, show_exception=is_dev
        )
    except ErrorResponse as e:
        return _respond_with_basic_error(
            e.status_code, e.message, exception=e, show_exception=is_dev
        )
    except TypedErrorResponse as e:
        return _respond_with_typed_error(
            e.status_code, e.error_type, e.body, exception=e, show_exception=is_dev
        )
    except ValidationError as e:
        return _respond_with_typed_error(
            HTTPStatus.BAD_REQUEST,
            "validation",
            e.messages,
            exception=e,
            show_exception=is_dev,
        )
    except ServiceUnavaliableError as e:
        return _respond_with_basic_error(
            HTTPStatus.SERVICE_UNAVAILABLE, e.reason, exception=e, show_exception=is_dev
        )
    except Exception as e:
        logger.exception("Unhandled exception")
        if is_dev:
            return _respond_with_basic_error(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Unhandled exception",
                exception=e,
                show_exception=is_dev,
            )
        else:
            raise


def build_request_context(event: LambdaApiGatewayEvent, *, is_dev_stage: bool):
    path = event["requestContext"]["http"]["path"]
    method = event["requestContext"]["http"]["method"]
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        raw_body = "{}"
    if event["isBase64Encoded"]:
        body = base64.b64decode(raw_body).decode("utf-8")
        try:
            body = _get_main_file_content(body)
        except ValueError:
            logger.exception("Failed to read base64 payload")
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")
        is_body_form_data = True
    else:
        body = json.loads(raw_body)
        is_body_form_data = False
    query_params = CaseInsensitiveStringMapping(event.get("queryStringParameters", {}))
    headers = CaseInsensitiveStringMapping(event["headers"])
    cookies = CaseInsensitiveStringMapping(
        load_cookies(event.get("cookies", []), headers, is_dev_stage=is_dev_stage)
    )
    ip = event["requestContext"]["http"]["sourceIp"]
    user_agent = event["requestContext"]["http"]["userAgent"]

    return RequestContext(
        path,
        cast(HttpMethod, method),
        query_params,
        body,
        cookies,
        headers,
        raw_body,
        is_body_form_data,
        ip,
        user_agent,
    )


def respond(
    status_code: HTTPStatus,
    body: Any | None = None,
    headers: dict[str, str] | None = None,
    cookies: list[str] | None = None,
):
    if not headers:
        headers = {}
    if not cookies:
        cookies = []

    response: dict[str, Any] = {
        "isBase64Encoded": False,
        "statusCode": status_code,
        "headers": {"content-type": "application/json", **headers},
        "cookies": cookies,
    }

    if body:
        response["body"] = json.dumps(body, indent=2, cls=DecimalEncoder)

    return response


def is_cors_request(event: LambdaApiGatewayEvent):
    http_method = event["requestContext"]["http"]["method"]
    return http_method == "OPTIONS"


class DecimalEncoder(json.JSONEncoder):
    def default(self, o: Any):
        if isinstance(o, Decimal):
            return int(o)
        return json.JSONEncoder.default(self, o)


def load_cookies(
    cookies_array: list[str],
    headers: CaseInsensitiveStringMapping[str],
    *,
    is_dev_stage: bool,
):
    dev_headers = {}
    if is_dev_stage:
        with contextlib.suppress(KeyError):
            dev_headers = {"auth": headers["x-auth"], "refresh": headers["x-refresh"]}
    return {**parse_cookies(cookies_array), **dev_headers}


def parse_cookies(cookies: list[str]):
    cookies_dict: dict[str, str] = {}
    for cookie in cookies:
        name, value = cookie.split("=", 1)
        cookies_dict[name] = value
    return cookies_dict


def _get_main_file_content(body: str):
    content = body.split("\n")
    first_line = None
    last_line = None
    for line_number, line in enumerate(content):
        if line.strip() == "" and first_line is None:
            first_line = line_number + 1
        if first_line is not None and line.startswith("----"):
            last_line = line_number

    if first_line is None or last_line is None:
        error_message = f"Did not expect this type of post body input; body: {body}"
        raise ValueError(error_message)

    body_content = content[first_line:last_line]

    return "\n".join(body_content).strip()


def respond_with_cookies(
    status_code: HTTPStatus,
    cookies: dict[str, Cookie],
    *,
    expire_cookies: bool = False,
    in_dev_stage: bool = False,
    headers: dict[str, str] | None = None,
):
    cookies_body = (
        {cookie_name: cookie_data.value for cookie_name, cookie_data in cookies.items()}
        if not expire_cookies
        else {}
    )

    if in_dev_stage:
        return respond(
            status_code,
            {**cookies_body, "status": "success"},
            headers=headers,
            cookies=make_cookie_strings(cookies),
        )
    return respond(
        status_code,
        {"status": "success"},
        headers=headers,
        cookies=make_cookie_strings(cookies),
    )


def make_cookie_strings(cookies: dict[str, Cookie]):
    return [cookie.as_string(cookie_name) for cookie_name, cookie in cookies.items()]


def success(body: Mapping[str, Any] | None = None):
    if not body:
        body = {}
    return respond(HTTPStatus.OK, {"status": "success", **body})


def _respond_with_basic_error(
    status_code: HTTPStatus,
    error_message: str,
    *,
    exception: Exception | None = None,
    show_exception: bool,
):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "error": error_message,
    }
    if show_exception and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def _respond_with_typed_error(
    status_code: HTTPStatus,
    error_type: str,
    body: dict[str, Any] | None = None,
    *,
    exception: Exception | None = None,
    show_exception: bool,
):
    response_body: dict[str, Any] = {
        "status": "error",
        "type": error_type,
    }

    if body:
        response_body["error"] = body

    if show_exception and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, response_body)


def _format_exception(exception: Exception):
    return [
        sep
        for line in traceback.format_exception(None, exception, exception.__traceback__)
        for sep in line.rstrip().split("\n")
    ]


def redirect_found(new_url: str):
    return respond(HTTPStatus.FOUND, headers={"Location": new_url})


def redirect_found_with_cookies(
    new_url: str, cookies: dict[str, Cookie], *, in_dev_stage: bool
):
    return respond_with_cookies(
        HTTPStatus.FOUND,
        cookies,
        expire_cookies=False,
        in_dev_stage=in_dev_stage,
        headers={"Location": new_url},
    )


def redirect_other(new_url: str):
    return respond(HTTPStatus.SEE_OTHER, headers={"Location": new_url})


def not_implemented():
    return respond(HTTPStatus.NOT_IMPLEMENTED, {"status": "not implemented"})
