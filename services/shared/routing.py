import base64
from decimal import Decimal
from http import HTTPStatus
import json
import logging
import traceback
from typing import Any, Callable, NamedTuple, Optional, Union

from .error import ErrorResponse, PermissionsError
from .types import LambdaApiGatewayEvent
from .user import User


RequestContext = NamedTuple(
    "RequestContext",
    [
        ("path", str),
        ("method", str),
        ("query_params", dict[str, str]),
        ("body", Any),
        ("cookies", dict[str, str]),
        ("headers", dict[str, str]),
        ("raw_body", str),
        ("is_body_form_data", bool),
    ],
)


Routes = dict[str, dict[str, Callable[[RequestContext, User], dict[str, Any]]]]

logger = logging.getLogger(__name__)


def run_router(
    event: LambdaApiGatewayEvent,
    authorized_user: Callable[[RequestContext], User],
    routes: Routes,
    is_dev_stage: bool,
):
    if is_cors_request(event):
        return respond(HTTPStatus.OK)

    context = build_request_context(event, is_dev_stage)

    try:
        handler_function = routes[context.path][context.method]
    except KeyError:
        return respond(HTTPStatus.NOT_FOUND, body=event if is_dev_stage else None)

    try:
        response = handler_function(
            context,
            authorized_user(context),
        )
    except PermissionsError as e:
        return respond_with_error(
            HTTPStatus.FORBIDDEN, e.reason, exception=e, show_exception=is_dev_stage
        )
    except ErrorResponse as e:
        response = respond_with_error(
            e.status_code, e.message, exception=e, show_exception=is_dev_stage
        )
    except Exception as e:
        logger.exception("Unhandled exception")
        if is_dev_stage:
            response = respond_with_error(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Unhandled exception",
                exception=e,
                show_exception=is_dev_stage,
            )
        else:
            raise

    return response


def build_request_context(event: LambdaApiGatewayEvent, is_dev_stage: bool):
    path = event["requestContext"]["http"]["path"]
    method = event["requestContext"]["http"]["method"]
    raw_body = event.get("body", "{}")
    if event["isBase64Encoded"]:
        body = base64.b64decode(raw_body).decode("utf-8")
        body = _get_main_file_content(body)
        is_body_form_data = True
    else:
        body = json.loads(raw_body)
        is_body_form_data = False
    query_params = event.get("queryStringParameters", {})
    headers = event["headers"]
    cookies = load_cookies(event.get("cookies", []), headers, is_dev_stage)

    return RequestContext(
        path, method, query_params, body, cookies, headers, raw_body, is_body_form_data
    )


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
        raise ValueError("Did not expect this type of post body input")

    body_content = content[first_line:last_line]

    return "\n".join(body_content).strip()


class DecimalEncoder(json.JSONEncoder):
    def default(self, o: Any):
        if isinstance(o, Decimal):
            return int(o)
        return json.JSONEncoder.default(self, o)


def respond(
    status_code: HTTPStatus,
    body: Optional[Any] = None,
    headers: Optional[dict[str, str]] = None,
):
    if not headers:
        headers = {}

    response: dict[str, Any] = {
        "isBase64Encoded": False,
        "statusCode": status_code,
        "headers": {"content-type": "application/json", **headers},
    }

    if body:
        response["body"] = json.dumps(body, indent=2, cls=DecimalEncoder)

    return response


def success(body: Optional[dict[str, Any]] = None):
    if not body:
        body = {}
    return respond(HTTPStatus.OK, {"status": "succeeded", **body})


def respond_with_error(
    status_code: HTTPStatus,
    error_message: Union[str, list[str], dict[str, Any]],
    *,
    exception: Optional[Exception] = None,
    show_exception: bool
):
    response_body: dict[str, Union[str, list[str], dict[str, Any]]] = {
        "error": error_message
    }
    if show_exception and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def _format_exception(exception: Exception):
    return [
        sep
        for line in traceback.format_exception(None, exception, exception.__traceback__)
        for sep in line.rstrip().split("\n")
    ]


def load_cookies(cookies_array: list[str], headers: dict[str, str], is_dev_stage: bool):
    if is_dev_stage:
        try:
            return {"auth": headers["x-auth"], "refresh": headers["x-refresh"]}
        except KeyError:
            pass
    return parse_cookies(cookies_array)


def parse_cookies(cookies: list[str]):
    cookies_dict: dict[str, str] = {}
    for cookie in cookies:
        name, value = cookie.split("=")
        cookies_dict[name] = value
    return cookies_dict


def is_cors_request(event: LambdaApiGatewayEvent):
    http_method = event["requestContext"]["http"]["method"]
    return http_method == "OPTIONS"


def redirect_found(new_url: str):
    return respond(HTTPStatus.FOUND, headers={"Location": new_url})


def redirect_other(new_url: str):
    return respond(HTTPStatus.SEE_OTHER, headers={"Location": new_url})
