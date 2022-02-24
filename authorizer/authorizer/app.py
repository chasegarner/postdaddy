from dataclasses import asdict
import json
import os
import traceback
from typing import Any, Optional, Union

from .client import HighLevelCognitoClient
from .types import Credentials, LambdaApiGatewayEvent, Tokens


DEBUG = os.environ.get("STAGE", "prod") == "beta"
DOMAIN_NAME = os.environ.get("DOMAIN_NAME", "<not_loaded>")
CLIENT_ID = os.environ.get("CLIENT_ID", "<not_loaded>")
CLIENT_SECRET = os.environ.get("CLIENT_SECRET", "<not_loaded>")
USER_POOL_ID = os.environ.get("USER_POOL_ID", "<not_loaded>")

MAIN_APP = f"https://app.{DOMAIN_NAME}"
LOGIN_PAGE = f"https://{DOMAIN_NAME}/login"


def handler(event: LambdaApiGatewayEvent, _context: Any):
    http_method = event["requestContext"]["http"]["method"]

    # Allow CORS requests to succeed
    if http_method == "OPTIONS":
        return respond(200)

    path = event["requestContext"]["http"]["path"]
    query_params = event.get("queryStringParameters", {})
    body = json.loads(event.get("body", "{}"))

    try:
        handler_function = ROUTES[path][http_method]
    except KeyError:
        return respond(404, body=event if DEBUG else None)

    client = HighLevelCognitoClient(
        pool_id=USER_POOL_ID, client_id=CLIENT_ID, client_secret=CLIENT_SECRET
    )

    try:
        cookies = parse_cookies(event.get("cookies", []))
        response = handler_function(
            query_params=query_params,
            body=body,
            cookies=cookies,
            client=client,
        )
    except BadRequest as e:
        response = respond_with_error(400, "Bad request")
    except Exception as e:
        response = respond_with_error(500, "Unhandled exception", exception=e)

    return response


def respond(
    status_code: int,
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
        response["body"] = json.dumps(body, indent=2)

    return response


def redirect(
    redirect_header: str,
    cookies: Optional[dict[str, str]] = None,
    expire_cookies: bool = False,
):
    if not cookies:
        cookies = {}
    return respond(
        302,
        headers={
            **make_cookie_header(cookies, expire_cookies),
            "Location": redirect_header,
        },
    )


def respond_with_cookies(
    status_code: int,
    cookies: dict[str, str],
    expire_cookies: bool = False,
):
    return respond(
        status_code,
        headers={
            **make_cookie_header(cookies, expire_cookies),
        },
    )


def make_cookie_header(cookies: dict[str, str], expire: bool):
    return {"Set-Cookie": make_cookie_string(cookies, expire)}


def make_cookie_string(cookies: dict[str, str], expire: bool):
    base = ",".join(f"{name}={value}" for name, value in cookies.items())
    expire_string = "; Max-Age=0" if expire else ""
    return f"{base}; HttpOnly; SamSite=Lax; Secure; Domain={DOMAIN_NAME}{expire_string}"


def respond_with_error(
    status_code: int,
    error_message: Union[str, list[str]],
    *,
    exception: Optional[Exception] = None,
):
    response_body: dict[str, Union[str, list[str]]] = {"error": error_message}
    if DEBUG and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def _format_exception(exception: Exception):
    return [
        sep
        for line in traceback.format_exception(None, exception, exception.__traceback__)
        for sep in line.rstrip().split("\n")
    ]


def sign_up(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    if cookies.get("auth"):
        raise BadRequest("User is already signed up and logged in.")
    credentials = get_credentials(body)
    client.sign_up(credentials)
    tokens = client.login(credentials)
    return respond_with_cookies(200, cookies=asdict(tokens))


def login(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    if cookies.get("auth"):
        raise BadRequest("User is already logged in")
    credentials = get_credentials(body)
    tokens = client.login(credentials)
    return respond_with_cookies(200, cookies=asdict(tokens))


def logout(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    if refresh_token := cookies["refresh"]:
        client.revoke_token(refresh_token)
        return respond_with_cookies(
            200, cookies=asdict(Tokens.empty()), expire_cookies=True
        )
    return respond(200)


def refresh_token(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    if refresh_token := cookies.get("refresh"):
        tokens = client.refresh_token(refresh_token)
        return respond(200, headers={**make_cookie_header(asdict(tokens), False)})
    return respond(401)


def get_credentials(body: dict[str, Any]):
    try:
        return Credentials(body["username"], body["password"])
    except KeyError:
        raise BadRequest("Missing username and/or password")


def get_user_info(*, query_params: dict[str, str], body: dict[str, Any]):
    return respond(501)
    # if not cookies:
    #     respond_with_error(400, "Cookies missing")
    # auth_token = parse_auth_cookie(cookies)
    # client = boto3.client("cognito-idp")
    # try:
    #     response = client.get_user(AccessToken=auth_token)
    # except Exception as e:
    #     return respond_with_error(500, "User lookup failed", exception=e)
    # return respond(200, body=response)


def parse_cookies(cookies: list[str]):
    cookies_dict: dict[str, str] = {}
    for cookie in cookies:
        name, value = cookie.split("=")
        cookies_dict[name] = value
    return cookies_dict


ROUTES = {
    "/login": {
        "POST": login,
    },
    "/logout": {"POST": logout},
    "/sign-up": {"POST": sign_up},
    "/refresh-token": {"POST": refresh_token},
}


class BadRequest(Exception):
    pass
