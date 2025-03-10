from http import HTTPStatus
import logging
import os
import re
import time
import traceback
from typing import TYPE_CHECKING, Any, Final, ReadOnly, TypedDict, cast
from urllib.parse import quote_plus

from aws_lambda_powertools import Tracer

from authenticator.auth import (
    AuthorizationError,
    AuthSpecificHighLevelCognitoClient,
    BadInputError,
    SimplePasswordError,
    TransientSignUpError,
    UserBannedError,
    UsernameAlreadyExistsError,
    UserSignUpManager,
    ValidationLambdaError,
)
from authenticator.model import SECONDS_IN_A_MONTH, Credentials, ErrorCodes, Tokens
from authenticator.password_reset import PasswordUpdater
from authenticator.validations import validate_reset_password_request
from shared.aws.dynamo import DynamoAdapter
from shared.aws.lambda_types import LambdaApiGatewayEvent
from shared.aws.secret import get_secret
from shared.aws.sqs import SqsAdapter
from shared.config import ConfigGetter
from shared.date import get_iso_time_string
from shared.emails import EmailSender, EmailUpdater
from shared.environment import get_effective_application_stage_name, require
from shared.error import PreconditionError, ResourceNotFoundError, ValidationError
from shared.event_manager import EventManager
from shared.events.model import EventType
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
from shared.simple_hmac import generate_hmac
from shared.tc import trycast
from shared.user import NativeUserManager

if TYPE_CHECKING:
    from shared.events.account import SignUpCompletedEvent


STAGE: Final = os.environ.get("STAGE", "prod")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

_APP_CONFIG_BUCKET: Final = require("APP_CONFIG_BUCKET")
IN_DEV_STAGE: Final = STAGE == "dev"
DOMAIN_NAME: Final = require("DOMAIN_NAME")
_USERS_TABLE_NAME: Final = require("USERS_TABLE_NAME")
COGNITO_DOMAIN_NAME: Final = f"federate.{DOMAIN_NAME}"
SOCIAL_AUTH_REDIRECT_URL: Final = f"https://auth.{DOMAIN_NAME}/complete-social-login"
FIRST_TIME_SOCIAL_LOGIN_URL: Final = f"https://auth.{DOMAIN_NAME}/first-login"
MAIN_APPLICATION_URL: Final = f"https://app.{DOMAIN_NAME}/"
LOGIN_URL: Final = f"https://{DOMAIN_NAME}/sign-in"
CLIENT_ID: Final = require("CLIENT_ID")
CLIENT_SECRET: Final = require("CLIENT_SECRET")
ANTI_CSRF_COOKIE_NAME: Final = "csrf"
LOGGED_IN_COOKIE_NAME: Final = "logged-in"
USER_POOL_ID: Final = require("USER_POOL_ID")
EMAIL_VERIFICATION_TABLE_NAME: Final = require("EMAIL_VERIFICATION_TABLE_NAME")
MISC_AUTH_TABLE_NAME: Final = require("MISC_AUTH_TABLE_NAME")
APP_SECRET_KEY_NAME: Final = require("APP_SECRET_KEY_NAME")
EMPTY_COOKIES: Final = {
    **Tokens.empty().as_cookies(DOMAIN_NAME, expire=True),
    LOGGED_IN_COOKIE_NAME: Cookie(
        "", DOMAIN_NAME, http_only=False, max_age=0, path="/"
    ),
    ANTI_CSRF_COOKIE_NAME: Cookie(
        "", DOMAIN_NAME, http_only=False, max_age=0, path="/"
    ),
}
UNKNOWN_ERROR_STRING: Final = "An unknown error occurred. Please try again later."
_EVENT_QUEUE_URL: Final = require("EVENT_QUEUE_URL")
_EVENT_TABLE_NAME: Final = require("EVENT_TABLE_NAME")
_SEND_EMAIL_QUEUE_URL: Final = require("SEND_EMAIL_QUEUE_URL")
_EMAIL_MARKETING_ENABLED: Final = require("EMAIL_MARKETING_ENABLED") == "true"

_get_app_config: Final = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
STAGE_NAME: Final = get_effective_application_stage_name()

logger: Final = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

logging.getLogger("aws_embedded_metrics").setLevel(logging.WARNING)
logging.getLogger("aws_xray_sdk").setLevel(logging.ERROR)
logging.getLogger("botocore.credentials").setLevel(logging.WARNING)
logging.getLogger("codeguru_profiler_agent").setLevel(logging.WARNING)

tracer: Final = Tracer(service="AuthenticationService")
_secret_key: Final = get_secret(APP_SECRET_KEY_NAME)["key"]


_users_table_adapter: Final = DynamoAdapter(_USERS_TABLE_NAME)
_email_verification_table_adapter: Final = DynamoAdapter(EMAIL_VERIFICATION_TABLE_NAME)
_client: Final = AuthSpecificHighLevelCognitoClient(
    pool_id=USER_POOL_ID,
    client_id=CLIENT_ID,
    client_secret=CLIENT_SECRET,
    cognito_domain=COGNITO_DOMAIN_NAME,
)
_user_manager: Final = UserSignUpManager(
    NativeUserManager(_users_table_adapter),
    _client,
)
_email_queue_adapter: Final = SqsAdapter(_SEND_EMAIL_QUEUE_URL)
_password_updater: Final = PasswordUpdater(
    DynamoAdapter(MISC_AUTH_TABLE_NAME),
    DynamoAdapter(EMAIL_VERIFICATION_TABLE_NAME),
    _user_manager,
    DOMAIN_NAME,
    EmailSender(_email_queue_adapter),
)
_id_builder: Final = VerifiedUniqueUuidBuilder(DynamoAdapter(MISC_AUTH_TABLE_NAME))
_event_manager: Final = EventManager(
    SqsAdapter(_EVENT_QUEUE_URL), DynamoAdapter(_EVENT_TABLE_NAME)
)
router: Final = Router(development=IN_DEV_STAGE, handle_exceptions=False)


@tracer.capture_lambda_handler
def handler(event: LambdaApiGatewayEvent, _context: Any):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    try:
        response = router.run(event)
    except PreconditionError:
        # TODO: Metric/alert here
        response = _respond_with_error_message(
            HTTPStatus.INTERNAL_SERVER_ERROR, "Precondition failed"
        )
    except ErrorResponse as e:
        response = _respond_with_error_code(e.status_code, e.error_code)
    except TextErrorResponse as e:
        return _respond_with_error_message(e.status_code, e.message, exception=e)
    except Exception as e:
        logger.exception("Unhandled exception")
        if IN_DEV_STAGE:
            response = _respond_with_error_message(
                HTTPStatus.INTERNAL_SERVER_ERROR, "Unhandled exception", exception=e
            )
        else:
            raise

    return response


def _respond_with_error_code(
    status_code: HTTPStatus,
    error_code: ErrorCodes,
    *,
    exception: Exception | None = None,
):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
        "type": "code",
        "error": error_code,
    }
    if IN_DEV_STAGE and exception:
        response_body["exception"] = _format_exception(exception)
    return respond(status_code, body=response_body)


def _respond_with_error_message(
    status_code: HTTPStatus,
    error_message: str,
    *,
    exception: Exception | None = None,
):
    response_body: dict[str, str | list[str]] = {
        "status": "error",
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
    if not _get_app_config()["control"][STAGE_NAME].get("sign_up_enabled", True):
        raise ErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, ErrorCodes.NEW_SIGN_UPS_DISABLED
        )

    try:
        credentials = Credentials.from_signup(context.body)
    except ValidationError:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, ErrorCodes.BAD_OR_MISSING_CREDENTIALS
        )

    marketing_opt_in = context.body.get("marketing_opt_in", False)
    if not isinstance(marketing_opt_in, bool):
        marketing_opt_in = False

    if not _EMAIL_MARKETING_ENABLED:
        marketing_opt_in = False

    try:
        unique_user_id = _user_manager.sign_up(
            credentials, _id_builder, marketing_opt_in=marketing_opt_in
        )
    except UsernameAlreadyExistsError:
        raise ErrorResponse(HTTPStatus.CONFLICT, ErrorCodes.USERNAME_TAKEN)
    except SimplePasswordError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.PASSWORD_TOO_SIMPLE)
    except BadInputError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.OTHER_BAD_INPUT)
    except ValidationLambdaError:
        # TODO: Metric for this and other known authenticator errors
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.SYSTEM_ERROR)
    except TransientSignUpError:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR, ErrorCodes.TEMPORARY_SIGN_UP_ERROR
        )

    email_client = EmailUpdater(
        _email_verification_table_adapter,
        _user_manager,
        DOMAIN_NAME,
        EmailSender(_email_queue_adapter),
    )

    try:
        email_client.send_confirm_email_message(
            unique_user_id, credentials.username, None
        )
    except PreconditionError:
        _user_manager.delete_user_by_id_and_email_address(
            unique_user_id, credentials.username
        )
        raise

    try:
        _record_sign_up(
            context,
            unique_user_id,
            credentials.username,
            marketing_opt_in=marketing_opt_in,
            using_social=False,
        )
    except Exception:
        logger.exception(
            "Failed to record a sign-up for %s (%s)",
            unique_user_id,
            credentials.username,
        )

    return _attempt_login(_client, credentials)


@router.route("/login", method=HttpMethod.POST)
def login(context: RequestContext):
    if not _get_app_config()["control"][STAGE_NAME].get("sign_in_enabled", True):
        raise ErrorResponse(
            HTTPStatus.SERVICE_UNAVAILABLE, ErrorCodes.SIGN_INS_DISABLED
        )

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
    client: AuthSpecificHighLevelCognitoClient,
    credentials: Credentials,
):
    try:
        tokens = client.login(credentials)
    except UserBannedError:
        raise ErrorResponse(HTTPStatus.FORBIDDEN, ErrorCodes.USER_BANNED)
    except AuthorizationError:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, ErrorCodes.INVALID_CREDENTIALS)
    return _respond_with_login_cookies(tokens)


def _respond_with_login_cookies(tokens: Tokens, redirect_url: str | None = None):
    all_cookies = {
        **tokens.as_cookies(DOMAIN_NAME, expire=False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, http_only=False, max_age=SECONDS_IN_A_MONTH, path="/"
        ),
        ANTI_CSRF_COOKIE_NAME: Cookie(
            generate_hmac(_secret_key, tokens.auth),
            DOMAIN_NAME,
            http_only=False,
            max_age=SECONDS_IN_A_MONTH,
            path="/",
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

    try:
        _record_sign_up(
            context,
            token_row["user_id"],
            token_row["email_address"],
            marketing_opt_in=_EMAIL_MARKETING_ENABLED,
            using_social=True,
        )
    except Exception:
        logger.exception(
            "Failed to record a sign-up for %s (%s)",
            token_row["user_id"],
            token_row["email_address"],
        )

    # Confirming the user's email here creates a contact in ActiveCampaign
    # and ensures both verification attributes (user table + Cognito) are synchronized.
    user = _user_manager.get_user(token_row["user_id"])
    try:
        _user_manager.mark_email_address_as_verified(user)
    except Exception:
        logger.exception(
            "Failed to run the confirm email event for %s (%s)",
            token_row["user_id"],
            token_row["email_address"],
        )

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
        logger.exception("ALERT: You should handle this error in refresh_token")
        return respond_with_cookies(
            HTTPStatus.UNAUTHORIZED,
            cookies=EMPTY_COOKIES,
            expire_cookies=True,
            in_dev_stage=IN_DEV_STAGE,
        )

    all_cookies = {
        **new_tokens.as_cookies(DOMAIN_NAME, expire=False),
        LOGGED_IN_COOKIE_NAME: Cookie(
            "true", DOMAIN_NAME, http_only=False, max_age=SECONDS_IN_A_MONTH, path="/"
        ),
        ANTI_CSRF_COOKIE_NAME: Cookie(
            generate_hmac(_secret_key, new_tokens.auth),
            DOMAIN_NAME,
            http_only=False,
            max_age=SECONDS_IN_A_MONTH,
            path="/",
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
        raise ErrorResponse(HTTPStatus.NOT_FOUND, ErrorCodes.PASSWORD_RESET_NOT_FOUND)
    return success()


VALID_SOCIAL_LOGIN_TYPES: Final = frozenset(["google", "facebook"])


SOCIAL_TYPES_TO_VALUES: Final[dict[str, str]] = {
    "facebook": "Facebook",
    "google": "Google",
    "apple": "SignInWithApple",
}


class SocialInitRequest(TypedDict):
    type: ReadOnly[str]


@router.route("/init-social-login", method=HttpMethod.GET)
def generate_social_login_link(context: RequestContext):
    if IN_DEV_STAGE:
        raise ErrorResponse(HTTPStatus.NOT_IMPLEMENTED, ErrorCodes.UNSUPPORTED)

    # TODO: Add state for CSRF protection
    request = trycast(SocialInitRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.SOCIAL_LOGIN_ERROR)
    if request["type"] not in VALID_SOCIAL_LOGIN_TYPES:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, ErrorCodes.SOCIAL_LOGIN_ERROR)

    return success(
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
            except Exception:
                logger.error(
                    "invalid_request error recieved from Cognito without an error_description; Request %s",
                    context.query_params,
                )
                error_message = UNKNOWN_ERROR_STRING
            else:
                if not _get_app_config()["control"][STAGE_NAME].get(
                    "sign_up_enabled", True
                ):
                    return _redirect_to_login_page(ErrorCodes.NEW_SIGN_UPS_DISABLED)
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

    if not _get_app_config()["control"][STAGE_NAME].get("sign_in_enabled", True):
        return _redirect_to_login_page(ErrorCodes.SIGN_INS_DISABLED)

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


def _parse_referral_cookie(referral_cookie: str) -> dict[str, str | None]:
    if referral_cookie == "":
        return {}
    return {
        key: value if value else None
        for key, value in (field.split("=") for field in referral_cookie.split("&"))
    }


def _parse_field_int(value: str | None):
    if value:
        try:
            return int(value)
        except ValueError:
            pass
    return None


def _record_sign_up(
    context: RequestContext,
    user_id: str,
    email_address: str,
    *,
    marketing_opt_in: bool,
    using_social: bool,
):
    try:
        referral_cookie_values = _parse_referral_cookie(
            context.cookies.get("pd-referral", "")
        )
    except Exception:
        referral_cookie_values = {}

    term_cookie_value = context.cookies.get("pd-term", "").lower().strip()[:120]

    event: SignUpCompletedEvent = {
        "event_type": EventType.SIGN_UP_COMPLETED,
        "payload": {
            "ip": context.ip,
            "user_agent": context.user_agent if context.user_agent != "" else None,
            "email_address": email_address.lower(),
            "marketing_opt_in": marketing_opt_in,
            "using_social": using_social,
            "campaign": referral_cookie_values.get("campaign"),
            "medium": referral_cookie_values.get("medium"),
            "source": referral_cookie_values.get("source"),
            "term": None if term_cookie_value == "" else term_cookie_value,
            "language": referral_cookie_values.get("language"),
            "timezone": referral_cookie_values.get("timezone"),
            "screen_x": _parse_field_int(referral_cookie_values.get("x")),
            "screen_y": _parse_field_int(referral_cookie_values.get("y")),
            "pixel_ratio": _parse_field_int(referral_cookie_values.get("ratio")),
            "creation_timestamp": get_iso_time_string(),
        },
    }

    _event_manager.run_event(user_id, event, retry_config={"max_retries": 3})
