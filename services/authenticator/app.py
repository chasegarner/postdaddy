import contextlib
from http import HTTPStatus
import json
import logging
import os
import traceback
from typing import Any, Optional, Union

from .client import (
    AuthorizationError,
    BadInputError,
    HighLevelCognitoClient,
    SimplePasswordError,
    UsernameAlreadyExistsError,
)
from .model import SECONDS_IN_A_MONTH, Cookie, Credentials, ErrorCodes, Tokens
from .password_reset import PasswordUpdater
from .validations import (
    validate_check_reset_validity_request,
    validate_reset_password_request,
)
from shared.config import get_access_checker
from shared.email import EmailSender, EmailUpdater
from shared.error import PreconditionError, ResourceNotFoundError, ValidationError
from shared.types import LambdaApiGatewayEvent
from shared.user import UserPool
from shared.util import require


STAGE = os.environ.get("STAGE", "prod")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

IN_DEV_STAGE = STAGE == "dev"
DOMAIN_NAME = require("DOMAIN_NAME")
CLIENT_ID = require("CLIENT_ID")
CLIENT_SECRET = require("CLIENT_SECRET")
LOGGED_IN_COOKIE_NAME = "logged-in"
USER_POOL_ID = require("USER_POOL_ID")
EMAIL_VERIFICATION_TABLE_NAME = require("EMAIL_VERIFICATION_TABLE_NAME")
SIGNUP_TOPIC_ARN = require("SIGNUP_TOPIC_ARN")
PASSWORD_RESET_TABLE_NAME = require("PASSWORD_RESET_TABLE_NAME")
EMPTY_COOKIES = {
    **Tokens.empty().as_cookies(DOMAIN_NAME, True),
    LOGGED_IN_COOKIE_NAME: Cookie("", DOMAIN_NAME, False, 0, "/"),
}


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


def handler(event: LambdaApiGatewayEvent, _context: Any):
    http_method = event["requestContext"]["http"]["method"]

    # Allow CORS requests to succeed
    if http_method == "OPTIONS":
        return respond(HTTPStatus.OK)

    path = event["requestContext"]["http"]["path"]
    query_params = event.get("queryStringParameters", {})

    try:
        body = json.loads(event.get("body", "{}"))
    except:
        return respond(HTTPStatus.BAD_REQUEST)

    try:
        handler_function = ROUTES[path][http_method]
    except KeyError:
        return respond(HTTPStatus.NOT_FOUND, body=event if IN_DEV_STAGE else None)

    try:
        client = HighLevelCognitoClient(
            pool_id=USER_POOL_ID, client_id=CLIENT_ID, client_secret=CLIENT_SECRET
        )
        cookies = load_cookies(event.get("cookies", []), event["headers"])
        response = handler_function(
            query_params=query_params,
            body=body,
            cookies=cookies,
            client=client,
        )
    except PreconditionError:
        # TODO: Metric/alert here
        response = respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Precondition failed"
        )
    except ErrorResponse as e:
        response = respond_with_error(e.status_code, e.error_code)
    except Exception as e:
        logger.exception("Unhandled exception")
        if IN_DEV_STAGE:
            response = respond_with_error(
                HTTPStatus.INTERNAL_SERVER_ERROR, "Unhandled exception", exception=e
            )
        else:
            raise

    return response


def respond(
    status_code: HTTPStatus,
    body: Optional[Any] = None,
    headers: Optional[dict[str, str]] = None,
    cookies: Optional[list[str]] = None,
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
        response["body"] = json.dumps(body, indent=2)

    return response


def respond_with_cookies(
    status_code: HTTPStatus,
    cookies: dict[str, Cookie],
    expire_cookies: bool = False,
):
    if IN_DEV_STAGE:
        return respond(
            status_code,
            {
                cookie_name: cookie_data.value
                for cookie_name, cookie_data in cookies.items()
            }
            if not expire_cookies
            else {},
            cookies=make_cookie_strings(cookies, expire_cookies),
        )
    return respond(status_code, cookies=make_cookie_strings(cookies, expire_cookies))


def make_cookie_strings(cookies: dict[str, Cookie], expire: bool):
    return [cookie.as_string(cookie_name) for cookie_name, cookie in cookies.items()]


def respond_with_error(
    status_code: HTTPStatus,
    error_message: Union[str, list[str]],
    *,
    exception: Optional[Exception] = None,
):
    response_body: dict[str, Union[str, list[str]]] = {"error": error_message}
    if IN_DEV_STAGE and exception:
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
    try:
        credentials = Credentials.from_sign_in(body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )

    checker = get_access_checker(STAGE)
    if not checker.is_allowed(credentials.username):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.USER_NOT_PERMITTED)

    try:
        user_id = client.sign_up(credentials)
    except UsernameAlreadyExistsError:
        raise ErrorResponse(HTTPStatus.CONFLICT, ErrorCodes.USERNAME_TAKEN)
    except SimplePasswordError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.PASSWORD_TOO_SIMPLE)
    except BadInputError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)

    email_client = EmailUpdater(
        EMAIL_VERIFICATION_TABLE_NAME,
        UserPool(USER_POOL_ID),
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        None,
    )

    try:
        email_client.send_confirm_email_message(user_id, credentials.username)
    except PreconditionError:
        client.delete_user(user_id)
        raise

    _send_signup_alert(credentials.username)

    return _attempt_login(client, credentials)


def login(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    try:
        credentials = Credentials.from_sign_in(body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )
    return _attempt_login(
        client,
        credentials,
    )


def _attempt_login(
    client: HighLevelCognitoClient,
    credentials: Credentials,
):
    try:
        tokens = client.login(credentials)
    except AuthorizationError:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, ErrorCodes.INVALID_CREDENTIALS)
    all_cookies = {
        **tokens.as_cookies(DOMAIN_NAME, False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, False, SECONDS_IN_A_MONTH, "/"
        ),
    }
    return respond_with_cookies(
        HTTPStatus.OK,
        cookies=all_cookies,
    )


def logout(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    if refresh_token := cookies.get("refresh"):
        client.revoke_token(refresh_token)
    if (
        cookies.get("auth")
        or cookies.get("refresh")
        or cookies.get(LOGGED_IN_COOKIE_NAME)
    ):
        return respond_with_cookies(
            HTTPStatus.OK, cookies=EMPTY_COOKIES, expire_cookies=True
        )
    return respond(HTTPStatus.OK)


def refresh_token(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    try:
        current_tokens = Tokens.from_dict(cookies)
    except ValueError:
        return respond_with_cookies(
            HTTPStatus.UNAUTHORIZED, cookies=EMPTY_COOKIES, expire_cookies=True
        )

    try:
        new_tokens = client.refresh_token(current_tokens)
    except Exception:
        logger.exception("TODO: You should handle this error in refresh_token")
        return respond_with_cookies(
            HTTPStatus.UNAUTHORIZED, cookies=EMPTY_COOKIES, expire_cookies=True
        )

    all_cookies = {
        **new_tokens.as_cookies(DOMAIN_NAME, False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, False, SECONDS_IN_A_MONTH, "/"
        ),
    }

    return respond_with_cookies(
        HTTPStatus.OK,
        all_cookies,
    )


def initiate_password_reset(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    try:
        credentials = Credentials.from_password_reset(body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )
    updater = _build_password_updater()
    updater.initiate_password_reset(credentials.username)
    return respond(HTTPStatus.OK)


def check_if_reset_valid(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    try:
        request = validate_check_reset_validity_request(query_params)
    except ValidationError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    updater = _build_password_updater()
    try:
        updater.get_password_reset_record(request["code"])
    except ResourceNotFoundError:
        return respond(HTTPStatus.NOT_FOUND)
    return respond(HTTPStatus.OK)


def complete_password_reset(
    *,
    query_params: dict[str, str],
    body: dict[str, Any],
    cookies: dict[str, str],
    client: HighLevelCognitoClient,
):
    try:
        request = validate_reset_password_request(body)
    except ValidationError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    updater = _build_password_updater()
    try:
        updater.update_user_password_from_reset(
            request["code"], request["new_password"]
        )
    except ResourceNotFoundError:
        return respond(HTTPStatus.NOT_FOUND)
    return respond(HTTPStatus.OK)


def _build_password_updater():
    return PasswordUpdater(
        PASSWORD_RESET_TABLE_NAME,
        EMAIL_VERIFICATION_TABLE_NAME,
        UserPool(USER_POOL_ID),
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
    )


def load_cookies(cookies_array: list[str], headers: dict[str, str]):
    if IN_DEV_STAGE:
        with contextlib.suppress(KeyError):
            return {"auth": headers["x-auth"], "refresh": headers["x-refresh"]}
    return parse_cookies(cookies_array)


def parse_cookies(cookies: list[str]):
    cookies_dict: dict[str, str] = {}
    for cookie in cookies:
        name, value = cookie.split("=", 1)
        cookies_dict[name] = value
    return cookies_dict


def _send_signup_alert(email: str):
    import boto3
    from mypy_boto3_sns import SNSClient

    try:
        sns: SNSClient = boto3.client("sns")  # type: ignore
        sns.publish(
            TopicArn=SIGNUP_TOPIC_ARN,
            Message=f"New PostDaddy sign-up in {STAGE} stage. User: {email}",
        )
    except:
        logger.exception("Failed to send a signup alert")


ROUTES = {
    "/login": {
        "POST": login,
    },
    "/logout": {"GET": logout, "POST": logout},
    "/sign-up": {"POST": sign_up},
    "/refresh-token": {"POST": refresh_token},
    "/reset-password": {"POST": initiate_password_reset},
    "/reset-password/confirm": {"POST": complete_password_reset},
    "/reset-password/verify": {"GET": check_if_reset_valid},
}


class ErrorResponse(Exception):
    def __init__(
        self,
        status_code: HTTPStatus,
        error_code: ErrorCodes,
        *args: object,
        clear_cookies: bool = False,
        **kwargs: object,
    ) -> None:
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.error_code = error_code
        self.clear_cookies = clear_cookies
