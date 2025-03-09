import base64
import hashlib
import hmac
from http import HTTPStatus
import json
import logging
import secrets
import string
from typing import Any, Final, ReadOnly, TypedDict

from botocore import exceptions
import httpx
import jwt
from mypy_boto3_cognito_idp.type_defs import AdminInitiateAuthResponseTypeDef

from authenticator.model import Credentials, Tokens
from shared.alerts import send_notification
from shared.aws.cognito import HighLevelCognitoClient, make_long_form_attributes
from shared.id_builder import IdBuilder
from shared.marketing.model import MarketingTier
from shared.user import NativeUserManager, UserManager

logger: Final = logging.getLogger(__name__)


class SuccessTokenReponse(TypedDict):
    access_token: ReadOnly[str]
    refresh_token: ReadOnly[str]
    token_type: ReadOnly[str]
    expires_in: ReadOnly[int]


class ErrorTokenResponse(TypedDict):
    error: ReadOnly[str]


TokenResponse = SuccessTokenReponse | ErrorTokenResponse


class AuthSpecificHighLevelCognitoClient(HighLevelCognitoClient):
    def __init__(
        self,
        pool_id: str,
        client_id: str,
        client_secret: str,
        cognito_domain: str,
    ):
        super().__init__(pool_id)
        self._client_id = client_id
        self._client_secret = client_secret
        self._cognito_domain = cognito_domain

    @property
    def token_endpoint(self):
        return f"https://{self._cognito_domain}/oauth2/token"

    def sign_up(self, credentials: Credentials, user_id: str):
        secret_hash = _make_secret_hash(
            self._client_secret, self._client_id, credentials.username
        )
        try:
            self._client.sign_up(
                ClientId=self._client_id,
                Username=credentials.username,
                Password=credentials.password,
                SecretHash=secret_hash,
            )
        except self._client.exceptions.UsernameExistsException:
            raise UsernameAlreadyExistsError(credentials.username)
        except self._client.exceptions.InvalidPasswordException:
            raise SimplePasswordError
        except self._client.exceptions.UserLambdaValidationException as e:
            # This exception leaks information to the client, should be logged only and replace with a generic message
            response_message: str = e.response["message"].replace(
                "PreSignUp failed with error ", ""
            )[:-1]
            logger.exception("Pre-signup lambda failed: %s", response_message)
            raise ValidationLambdaError
        except (
            exceptions.ParamValidationError,
            self._client.exceptions.InvalidParameterException,
        ):
            raise BadInputError
        except self._client.exceptions.UnexpectedLambdaException as e:
            logger.exception("Encountered an unexpected exception during a sign up")
            if "CodeArtifactUserPendingException" in e.response["message"]:
                # This can occur when the PreSignUp lambda has been dormant for too long and the container is still
                # spinning up when a sign up attempt occurs
                logger.error(
                    "Sign up failed because PreSignUp lambda is currently inactive; this is a transient state"
                )
                raise TransientSignUpError
            raise

        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=credentials.username,
            UserAttributes=make_long_form_attributes(
                {
                    "custom:uid": user_id,
                }
            ),
        )
        return user_id

    def login(self, credentials: Credentials):
        try:
            response = self._client.admin_initiate_auth(
                AuthFlow="ADMIN_USER_PASSWORD_AUTH",
                AuthParameters={
                    "USERNAME": credentials.username,
                    "PASSWORD": credentials.password,
                    "SECRET_HASH": _make_secret_hash(
                        self._client_secret, self._client_id, credentials.username
                    ),
                },
                ClientId=self._client_id,
                UserPoolId=self._pool_id,
            )
        except self._client.exceptions.InvalidParameterException:
            raise AuthorizationError
        except self._client.exceptions.NotAuthorizedException as e:
            if "User is disabled." in str(e):
                raise UserBannedError
            raise AuthorizationError
        # Return challenge info if received, else tokens
        return _get_tokens_from_response(response)

    def complete_login_with_social_account(self, code: str, redirect_uri: str):
        headers = {
            "Content-Type": "application/x-www-form-urlencoded",
            "Authorization": _make_basic_authentication_header_value(
                client_id=self._client_id, client_secret=self._client_secret
            ),
        }
        data = {
            "grant_type": "authorization_code",
            "client_id": self._client_id,
            "code": code,
            "redirect_uri": redirect_uri,
        }
        try:
            response = httpx.post(
                self.token_endpoint, headers=headers, data=data, timeout=5
            )
            if response.status_code >= HTTPStatus.BAD_REQUEST:
                logger.error(
                    "Got a %s status from the token endpoint, response %s",
                    response.status_code,
                    response.text,
                )
                error_message = "Failed to retrieve token for login"
                raise RuntimeError(error_message)
            try:
                token_data: TokenResponse = response.json()
            except json.JSONDecodeError:
                logger.error(
                    "Failed to decode a response from the token endpoint as JSON, data %s",
                    response.text,
                )
                error_message = "Failed to retrieve token for login"
                raise RuntimeError(error_message)
        except httpx.TimeoutException:
            logger.error(
                "Request to the token endpoint (%s) timed out", self.token_endpoint
            )
            error_message = "Login timed out"
            raise RuntimeError(error_message)

        if "error" in token_data:
            logger.error("Critical error; failed to get tokens for a federated login")
            logger.error("Request to %s: data [%s]", self.token_endpoint, data)
            logger.error("Response: [%s]", token_data)
            error_message = "Failed to complete login; internal error"
            raise RuntimeError(error_message)

        return Tokens(token_data["access_token"], token_data["refresh_token"])

    def create_native_user_and_link_social_account(
        self, email_address: str, provider_username: str, user_id: str
    ):
        tokens = self._create_native_user(email_address, user_id)
        self.link_social_account(email_address, provider_username)
        return tokens

    def refresh_token(self, tokens: Tokens):
        decoded_token: dict[str, str] = jwt.decode(
            tokens.auth, options={"verify_signature": False}
        )
        response = self._client.admin_initiate_auth(
            AuthFlow="REFRESH_TOKEN_AUTH",
            ClientId=self._client_id,
            UserPoolId=self._pool_id,
            AuthParameters={
                "SECRET_HASH": _make_secret_hash(
                    self._client_secret, self._client_id, decoded_token["username"]
                ),
                "REFRESH_TOKEN": tokens.refresh,
            },
        )
        return _get_tokens_from_response(response, tokens.refresh)

    def revoke_token(self, refresh_token: str):
        self._client.revoke_token(
            Token=refresh_token,
            ClientId=self._client_id,
            ClientSecret=self._client_secret,
        )

    def _create_native_user(self, email_address: str, user_id: str):
        self._client.admin_create_user(
            UserPoolId=self._pool_id,
            Username=email_address,
            MessageAction="SUPPRESS",
        )

        password = _make_random_password(32)

        self._client.admin_set_user_password(
            UserPoolId=self._pool_id,
            Username=email_address,
            Password=password,
            Permanent=True,
        )
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=email_address,
            UserAttributes=make_long_form_attributes(
                {
                    "email_verified": "true",
                    "custom:uid": user_id,
                }
            ),
        )

        return self.login(Credentials(email_address, password))


class UserSignUpManager(UserManager):
    def __init__(
        self,
        native_user_manager: NativeUserManager,
        cognito_client: AuthSpecificHighLevelCognitoClient,
    ):
        self._native_user_manager = native_user_manager
        self._cognito_client = cognito_client

    def sign_up(
        self,
        credentials: Credentials,
        id_builder: IdBuilder,
        *,
        marketing_opt_in: bool,
    ):
        user_id = id_builder.get_unique_id()
        self._cognito_client.sign_up(credentials, user_id)
        self._native_user_manager.unsafe_add_user(
            user_id,
            name="",
            email_address=credentials.username.lower(),
            email_verified=False,
            marketing_tier=MarketingTier.LEAD,
            marketing_opt_in=marketing_opt_in,
            marketing_contact_id=None,
        )
        _send_signup_alert(credentials.username)
        return user_id

    def sign_up_with_socials(
        self,
        email_address: str,
        provider_username: str,
        user_id: str,
    ):
        email_address = email_address.lower().strip()
        tokens = self._cognito_client.create_native_user_and_link_social_account(
            email_address, provider_username, user_id
        )
        self._native_user_manager.unsafe_add_user(
            user_id,
            name="",
            email_address=email_address.lower(),
            email_verified=True,
            marketing_tier=MarketingTier.LEAD,
            marketing_opt_in=True,
            marketing_contact_id=None,
        )
        _send_signup_alert(email_address)
        return tokens


def _get_tokens_from_response(
    response: AdminInitiateAuthResponseTypeDef,
    existing_refresh_token: str | None = None,
):
    try:
        result = response["AuthenticationResult"]
    except KeyError:
        error_message = "Did not expect a challenge here"
        raise RuntimeError(error_message)

    access_token = result.get("AccessToken")
    refresh_token = (
        existing_refresh_token if existing_refresh_token else result.get("RefreshToken")
    )

    if access_token is None or refresh_token is None:
        error_message = f"Failed to auth, tokens not in response: {result}"
        raise RuntimeError(error_message)

    return Tokens(access_token, refresh_token)


def _make_basic_authentication_header_value(*, client_id: str, client_secret: str):
    credentials = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode(
        "ascii"
    )
    return f"Basic {credentials}"


def _make_secret_hash(client_secret: str, client_id: str, username: str):
    h = hmac.new(
        client_secret.encode("utf-8"),
        (username + client_id).encode("utf-8"),
        hashlib.sha256,
    )
    digest = h.digest()
    return base64.b64encode(digest).decode()


def _make_random_password(length: int):
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _send_signup_alert(email: str):
    send_notification(f"New PostDaddy signup: {email}")


class ExpectedError(Exception):
    pass


class UsernameAlreadyExistsError(ExpectedError):
    def __init__(self, username: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.username = username


class SimplePasswordError(ExpectedError):
    pass


class AuthorizationError(ExpectedError):
    pass


class BadInputError(ExpectedError):
    pass


class ValidationLambdaError(ExpectedError):
    pass


class UserBannedError(ExpectedError):
    pass


class TransientSignUpError(ExpectedError):
    pass
