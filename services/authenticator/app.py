from http import HTTPStatus
import logging
import os
import re
import time
import traceback
from typing import Any, TypedDict, cast
from urllib.parse import quote_plus

from aws_lambda_powertools import Tracer

from shared.dynamo import DynamoAdapter
from shared.email import EmailSender, EmailUpdater
from shared.error import PreconditionError, ResourceNotFoundError, ValidationError
from shared.id_builder import VerifiedUniqueUuidBuilder
from shared.routing import (
    Cookie,
    HttpMethod,
    RequestContext,
    Router,
    redirect_found,
    redirect_found_with_cookies,
    respond,
    respond_with_cookies,
    success,
)
from shared.secret import get_secret
from shared.simple_hmac import generate_hmac
from shared.tc import trycast
from shared.types import LambdaApiGatewayEvent
from shared.user import UserManager, UserPool
from shared.util import require

from .client import (
    AuthorizationError,
    BadInputError,
    HighLevelCognitoClient,
    SimplePasswordError,
    UsernameAlreadyExistsError,
    ValidationLambdaError,
)
from .model import SECONDS_IN_A_MONTH, Credentials, ErrorCodes, Tokens
from .password_reset import PasswordUpdater
from .validations import (
    validate_check_reset_validity_request,
    validate_reset_password_request,
)

STAGE = os.environ.get("STAGE", "prod")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

IN_DEV_STAGE = STAGE == "dev"
DOMAIN_NAME = require("DOMAIN_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
COGNITO_DOMAIN_NAME = f"federate.{DOMAIN_NAME}"
SOCIAL_AUTH_REDIRECT_URL = f"https://auth.{DOMAIN_NAME}/v1/complete-social-login"
FIRST_TIME_SOCIAL_LOGIN_URL = f"https://auth.{DOMAIN_NAME}/v1/first-login"
MAIN_APPLICATION_URL = f"https://app.{DOMAIN_NAME}/"
LOGIN_URL = f"https://{DOMAIN_NAME}/login"
CLIENT_ID = require("CLIENT_ID")
CLIENT_SECRET = require("CLIENT_SECRET")
ANTI_CSRF_COOKIE_NAME = "csrf"
LOGGED_IN_COOKIE_NAME = "logged-in"
USER_POOL_ID = require("USER_POOL_ID")
EMAIL_VERIFICATION_TABLE_NAME = require("EMAIL_VERIFICATION_TABLE_NAME")
SIGNUP_TOPIC_ARN = require("SIGNUP_TOPIC_ARN")
MISC_AUTH_TABLE_NAME = require("MISC_AUTH_TABLE_NAME")
APP_SECRET_KEY_NAME = require("APP_SECRET_KEY_NAME")
EMPTY_COOKIES = {
    **Tokens.empty().as_cookies(DOMAIN_NAME, True),
    LOGGED_IN_COOKIE_NAME: Cookie("", DOMAIN_NAME, False, 0, "/"),
    ANTI_CSRF_COOKIE_NAME: Cookie("", DOMAIN_NAME, False, 0, "/"),
}
UNKNOWN_ERROR_STRING = "An unknown error occurred. Please try again later."


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)
tracer = Tracer(service="AuthenticationService")
_secret_key = get_secret(APP_SECRET_KEY_NAME)["key"]


_users_table_adapter = DynamoAdapter(_USERS_TABLE_NAME)
_user_manager = UserManager(_users_table_adapter)
_client = HighLevelCognitoClient(
    pool_id=USER_POOL_ID,
    client_id=CLIENT_ID,
    client_secret=CLIENT_SECRET,
    cognito_domain=COGNITO_DOMAIN_NAME,
    user_manager=_user_manager,
)
_password_updater = PasswordUpdater(
    MISC_AUTH_TABLE_NAME,
    EMAIL_VERIFICATION_TABLE_NAME,
    UserPool(USER_POOL_ID),
    DOMAIN_NAME,
    EmailSender(DOMAIN_NAME),
)
_id_builder = VerifiedUniqueUuidBuilder(DynamoAdapter(MISC_AUTH_TABLE_NAME))
router = Router(development=IN_DEV_STAGE, handle_exceptions=False)


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaApiGatewayEvent, _context: Any):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    try:
        response = router.run(event)
    except PreconditionError:
        # TODO: Metric/alert here
        response = respond_with_error_message(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Precondition failed"
        )
    except ErrorResponse as e:
        response = respond_with_error(e.status_code, e.error_code)
    except TextErrorResponse as e:
        return respond_with_error_message(e.status_code, e.message, exception=e)
    except Exception as e:
        logger.exception("Unhandled exception")
        if IN_DEV_STAGE:
            response = respond_with_error_message(
                HTTPStatus.INTERNAL_SERVER_ERROR, "Unhandled exception", exception=e
            )
        else:
            raise

    return response


def respond_with_error(
    status_code: HTTPStatus,
    error_message: ErrorCodes,
    *,
    exception: Exception | None = None,
):
    response_body: dict[str, str | list[str]] = {
        "type": "code",
        "error": error_message,
    }
    if IN_DEV_STAGE and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def respond_with_error_message(
    status_code: HTTPStatus,
    error_message: str,
    *,
    exception: Exception | None = None,
):
    response_body: dict[str, str | list[str]] = {
        "type": "message",
        "error": error_message,
    }
    if IN_DEV_STAGE and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def _format_exception(exception: Exception):
    return [
        sep
        for line in traceback.format_exception(None, exception, exception.__traceback__)
        for sep in line.rstrip().split("\n")
    ]


@router.route("/sign-up", method=HttpMethod.POST)
def sign_up(context: RequestContext):
    try:
        credentials = Credentials.from_sign_in(context.body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )

    try:
        unique_user_id = _client.sign_up(credentials, _id_builder)
    except UsernameAlreadyExistsError:
        raise ErrorResponse(HTTPStatus.CONFLICT, ErrorCodes.USERNAME_TAKEN)
    except SimplePasswordError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.PASSWORD_TOO_SIMPLE)
    except BadInputError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    except ValidationLambdaError as e:
        raise TextErrorResponse(HTTPStatus.BAD_REQUEST, e.message)

    email_client = EmailUpdater(
        EMAIL_VERIFICATION_TABLE_NAME,
        UserPool(USER_POOL_ID),
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        _user_manager,
        None,
    )

    try:
        email_client.send_confirm_email_message(unique_user_id, credentials.username)
    except PreconditionError:
        _client.delete_user(credentials.username, unique_user_id)
        raise

    _send_signup_alert(credentials.username)

    return _attempt_login(_client, credentials)


@router.route("/login", method=HttpMethod.POST)
def login(context: RequestContext):
    try:
        credentials = Credentials.from_sign_in(context.body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )
    return _attempt_login(
        _client,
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
    return _respond_with_login_cookies(tokens)


def _respond_with_login_cookies(tokens: Tokens, redirect_url: str | None = None):
    all_cookies = {
        **tokens.as_cookies(DOMAIN_NAME, False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, False, SECONDS_IN_A_MONTH, "/"
        ),
        ANTI_CSRF_COOKIE_NAME: Cookie(
            generate_hmac(_secret_key, tokens.auth),
            DOMAIN_NAME,
            False,
            SECONDS_IN_A_MONTH,
            "/",
        ),
    }
    if redirect_url:
        return redirect_found_with_cookies(
            redirect_url, cookies=all_cookies, in_dev_stage=IN_DEV_STAGE
        )
    else:
        return respond_with_cookies(
            HTTPStatus.OK, cookies=all_cookies, in_dev_stage=IN_DEV_STAGE
        )


@router.route("/logout", method=HttpMethod.GET)
def logout_get(context: RequestContext):
    return _logout(context)


@router.route("/logout", method=HttpMethod.POST)
def logout_post(context: RequestContext):
    return _logout(context)


def _logout(context: RequestContext):
    if refresh_token := context.cookies.get("refresh"):
        _client.revoke_token(refresh_token)
    if (
        context.cookies.get("auth")
        or context.cookies.get("refresh")
        or context.cookies.get(LOGGED_IN_COOKIE_NAME)
    ):
        return respond_with_cookies(
            HTTPStatus.OK,
            cookies=EMPTY_COOKIES,
            expire_cookies=True,
            in_dev_stage=IN_DEV_STAGE,
        )
    return success()


@router.route("/first-login", method=HttpMethod.GET)
def first_social_login(context: RequestContext):
    try:
        token = context.query_params["token"]
    except KeyError:
        return _redirect_to_login_page(
            "Login error. Please try again. (Token not in first-login request)"
        )

    d = DynamoAdapter(EMAIL_VERIFICATION_TABLE_NAME)

    token_row = None
    for _ in range(5):
        time.sleep(2)
        token_row = d.read({"name": "auth_id", "value": f"fl-{token}"})
        token_row = cast(dict[str, Any] | None, token_row)
        if token_row:
            break

    if not token_row:
        # Token row not found in db
        return _redirect_to_login_page("Social login temporarily unavailable")

    d.delete_with_partition_key_only({"name": "auth_id", "value": f"fl-{token}"})

    tokens = Tokens.from_dict(token_row)

    return _respond_with_login_cookies(tokens, MAIN_APPLICATION_URL)


@router.route("/refresh-token", method=HttpMethod.POST)
def refresh_token(context: RequestContext):
    try:
        current_tokens = Tokens.from_dict(context.cookies)
    except ValueError:
        return respond_with_cookies(
            HTTPStatus.UNAUTHORIZED,
            cookies=EMPTY_COOKIES,
            expire_cookies=True,
            in_dev_stage=IN_DEV_STAGE,
        )

    try:
        new_tokens = _client.refresh_token(current_tokens)
    except Exception:
        logger.exception("TODO: You should handle this error in refresh_token")
        return respond_with_cookies(
            HTTPStatus.UNAUTHORIZED,
            cookies=EMPTY_COOKIES,
            expire_cookies=True,
            in_dev_stage=IN_DEV_STAGE,
        )

    all_cookies = {
        **new_tokens.as_cookies(DOMAIN_NAME, False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, False, SECONDS_IN_A_MONTH, "/"
        ),
        ANTI_CSRF_COOKIE_NAME: Cookie(
            generate_hmac(_secret_key, new_tokens.auth),
            DOMAIN_NAME,
            False,
            SECONDS_IN_A_MONTH,
            "/",
        ),
    }

    return respond_with_cookies(HTTPStatus.OK, all_cookies, in_dev_stage=IN_DEV_STAGE)


@router.route("/reset-password", method=HttpMethod.POST)
def initiate_password_reset(context: RequestContext):
    try:
        credentials = Credentials.from_password_reset(context.body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )
    _password_updater.initiate_password_reset(credentials.username)
    return success()


@router.route("/reset-password/verify", method=HttpMethod.GET)
def check_if_reset_valid(context: RequestContext):
    try:
        request = validate_check_reset_validity_request(context.query_params)
    except ValidationError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    try:
        _password_updater.get_password_reset_record(request["code"])
    except ResourceNotFoundError:
        return respond(HTTPStatus.NOT_FOUND)
    return success()


@router.route("/reset-password/confirm", method=HttpMethod.POST)
def complete_password_reset(context: RequestContext):
    try:
        request = validate_reset_password_request(context.body)
    except ValidationError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    try:
        _password_updater.update_user_password_from_reset(
            request["code"], request["new_password"]
        )
    except ResourceNotFoundError:
        return respond(HTTPStatus.NOT_FOUND)
    return success()


VALID_SOCIAL_LOGIN_TYPES = frozenset(["google", "facebook"])


# TODO Maybe: Add sign-in with Apple
SOCIAL_TYPES_TO_VALUES: dict[str, str] = {
    "facebook": "Facebook",
    "google": "Google",
    "apple": "SignInWithApple",
}


class SocialInitRequest(TypedDict):
    type: str


@router.route("/init-social-login", method=HttpMethod.GET)
def generate_social_login_link(context: RequestContext):
    if IN_DEV_STAGE:
        raise ErrorResponse(HTTPStatus.NOT_IMPLEMENTED, ErrorCodes.UNSUPPORTED)

    # TODO: Add state for CSRF protection
    request = trycast(SocialInitRequest, context.query_params)
    if not request:
        raise TextErrorResponse(HTTPStatus.BAD_REQUEST, "Missing social login type")
    if request["type"] not in VALID_SOCIAL_LOGIN_TYPES:
        raise TextErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid social login type")

    return respond(
        HTTPStatus.OK,
        {"uri": _make_sign_in_uri(request["type"])},
    )


def _make_sign_in_uri(raw_provider: str):
    id_provider = SOCIAL_TYPES_TO_VALUES[raw_provider]
    return f"https://{COGNITO_DOMAIN_NAME}/oauth2/authorize?identity_provider={id_provider}&redirect_uri={SOCIAL_AUTH_REDIRECT_URL}-{raw_provider}&response_type=CODE&client_id={CLIENT_ID}&scope=aws.cognito.signin.user.admin email openid profile"


@router.route("/complete-social-login-facebook", method=HttpMethod.GET)
def complete_facebook_login(context: RequestContext):
    return _complete_social_login(context, "facebook")


@router.route("/complete-social-login-google", method=HttpMethod.GET)
def complete_google_login(context: RequestContext):
    return _complete_social_login(context, "google")


def _complete_social_login(context: RequestContext, provider: str):
    logger.warning(
        "Query params for /complete-social-login-%s: %s", provider, context.query_params
    )
    logger.warning(
        "Headers for /complete-social-login-%s: %s", provider, context.headers
    )

    if error_type := context.query_params.get("error"):
        if error_type == "invalid_request":
            try:
                error_message = context.query_params["error_description"]
            except:
                logger.error(
                    "invalid_request error recieved from Cognito without an error_description; Request %s",
                    context.query_params,
                )
                error_message = UNKNOWN_ERROR_STRING
            else:
                if error_message.startswith("Already found an entry for username"):
                    return _redirect_to_auth_workaround(provider)
                if "BT" in error_message:
                    return _redirect_to_token_provider(error_message)
                error_message = error_message.replace(
                    "PreSignUp failed with error ", ""
                )[:-2]
                logger.info(
                    "Recieved an invalid_request from Cognito, probably a user already signed up via email; Request: %s",
                    context.query_params,
                )
                if error_message.strip() == "":
                    error_message = UNKNOWN_ERROR_STRING
        else:
            error_message = UNKNOWN_ERROR_STRING
            logger.error(
                "Unknown error type %s; Request: %s", error_type, context.query_params
            )
        return _redirect_to_login_page(error_message)

    try:
        code = context.query_params["code"]
    except KeyError:
        logger.error(
            "Code not found, but no error either; Request %s", context.query_params
        )
        return _redirect_to_login_page(UNKNOWN_ERROR_STRING)

    try:
        tokens = _client.complete_login_with_social_account(
            code, f"{SOCIAL_AUTH_REDIRECT_URL}-{provider}"
        )
    except RuntimeError:
        return _redirect_to_login_page(UNKNOWN_ERROR_STRING)
    return _respond_with_login_cookies(tokens, redirect_url=MAIN_APPLICATION_URL)


def _redirect_to_login_page(error_message: str):
    return redirect_found(LOGIN_URL + f"?message={quote_plus(error_message)}")


def _redirect_to_auth_workaround(raw_provider: str):
    return redirect_found(_make_sign_in_uri(raw_provider))


def _redirect_to_token_provider(error_message: str):
    pattern = r"BT (.+) ET"
    token_match = re.search(pattern, error_message)
    if not token_match:
        return _redirect_to_login_page("Login error (BT not found)")
    try:
        token = token_match.group(1)
    except IndexError:
        return _redirect_to_login_page("Login error (match group 1 not found)")
    return redirect_found(FIRST_TIME_SOCIAL_LOGIN_URL + f"?token={token}")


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


class TextErrorResponse(Exception):
    def __init__(
        self, status_code: HTTPStatus, message: str, *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.status_code = status_code
        self.message = message
