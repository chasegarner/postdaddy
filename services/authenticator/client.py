import base64
import hashlib
import hmac
import json
import logging
import secrets
import string
from typing import Any, TypedDict

import boto3
from botocore import exceptions
import jwt
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_cognito_idp.type_defs import (
    AdminInitiateAuthResponseTypeDef,
    AttributeTypeTypeDef,
    UserTypeTypeDef,
)
import requests

from shared.alerts import send_notification
from shared.id_builder import IdBuilder
from shared.user import UserManager

from .model import Credentials, Tokens


class SuccessTokenReponse(TypedDict):
    access_token: str
    refresh_token: str
    token_type: str
    expires_in: int


class ErrorTokenResponse(TypedDict):
    error: str


TokenResponse = SuccessTokenReponse | ErrorTokenResponse


logger = logging.getLogger(__name__)


class HighLevelCognitoClient:
    def __init__(
        self,
        pool_id: str,
        client_id: str,
        client_secret: str,
        cognito_domain: str,
        user_manager: UserManager,
    ):
        self._client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
        self._pool_id = pool_id
        self._client_id = client_id
        self._client_secret = client_secret
        self._cognito_domain = cognito_domain
        self._user_manager = user_manager

    @property
    def token_endpoint(self):
        return f"https://{self._cognito_domain}/oauth2/token"

    def sign_up(self, credentials: Credentials, id_builder: IdBuilder):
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
            response_message: str = e.response["message"].replace(
                "PreSignUp failed with error ", ""
            )[:-1]
            raise ValidationLambdaError(response_message)
        except (
            exceptions.ParamValidationError,
            self._client.exceptions.InvalidParameterException,
        ):
            raise BadInputError
        user_id = id_builder.get_unique_id("u")
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=credentials.username,
            UserAttributes=_make_long_form_attributes(
                {
                    "custom:uid": user_id,
                }
            ),
        )
        self._user_manager.add_user(
            user_id, name="", email_address=credentials.username, email_verified=False
        )
        _send_signup_alert(credentials.username)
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
        except self._client.exceptions.NotAuthorizedException:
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
            with requests.post(
                self.token_endpoint, headers=headers, data=data, timeout=5
            ) as response:
                if response.status_code >= 400:
                    logger.error(
                        "Got a %s status from the token endpoint, response %s",
                        response.status_code,
                        response.text,
                    )
                    raise RuntimeError("Failed to retrieve token for login")
                try:
                    token_data: TokenResponse = response.json()
                except requests.JSONDecodeError:
                    logger.error(
                        "Failed to decode a response from the token endpoint as JSON, data %s",
                        response.text,
                    )
                    raise RuntimeError("Failed to retrieve token for login")
        except requests.Timeout:
            logger.error(
                "Request to the token endpoint (%s) timed out", self.token_endpoint
            )
            raise RuntimeError("Login timed out")

        if "error" in token_data:
            logger.error("Critical error; failed to get tokens for a federated login")
            logger.error("Request to %s: data [%s]", self.token_endpoint, data)
            logger.error("Response: [%s]", token_data)
            raise RuntimeError("Failed to complete login; internal error")

        return Tokens(token_data["access_token"], token_data["refresh_token"])

    def refresh_token(self, tokens: Tokens):  # TODO: Get username from auth token
        decoded_token: dict[str, str] = jwt.decode(tokens.auth, options={"verify_signature": False})  # type: ignore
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

    def delete_user(self, username: str, unique_user_id: str):
        self._client.admin_delete_user(UserPoolId=self._pool_id, Username=username)
        self._user_manager.delete_user(unique_user_id)

    def get_user_with_email_address(self, email_address: str):
        email_address = email_address.strip().lower()
        response = self._client.list_users(
            UserPoolId=self._pool_id, Filter=f'email = "{email_address}"'
        )
        users = response["Users"]
        if len(users) > 1:
            logger.warning(
                "User with email address [%s] has more than one account", email_address
            )
        if len(users) == 0:
            return None
        return users[0]

    def get_user_login_type(self, user: UserTypeTypeDef):
        flattened_attributes: dict[str, Any] = {
            item["Name"]: item.get("Value", "") for item in user.get("Attributes", [])
        }
        identities = flattened_attributes.get("identities", "")
        if not identities or len(identities) == 0 or identities == "[]":
            return "native"
        identities_list = json.loads(identities)
        return identities_list[0]["providerName"]

    def create_native_user_and_link_social_account(
        self, email_address: str, provider_username: str, id_builder: IdBuilder
    ):
        tokens = self._create_native_user(email_address, id_builder)
        self.link_social_account(email_address, provider_username)
        return tokens

    def link_social_account(self, email_address: str, provider_username: str):
        provider_name, provider_user_id = provider_username.split("_")
        provider_name = provider_name.capitalize()
        self._client.admin_link_provider_for_user(
            UserPoolId=self._pool_id,
            DestinationUser={
                "ProviderName": "Cognito",
                "ProviderAttributeValue": email_address,
            },
            SourceUser={
                "ProviderName": provider_name,
                "ProviderAttributeName": "Cognito_Subject",
                "ProviderAttributeValue": provider_user_id,
            },
        )

    def _create_native_user(self, email_address: str, id_builder: IdBuilder):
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
        unique_user_id = id_builder.get_unique_id("u")
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=email_address,
            UserAttributes=_make_long_form_attributes(
                {
                    "email_verified": "true",
                    "custom:uid": unique_user_id,
                }
            ),
        )
        self._user_manager.add_user(
            unique_user_id, name="", email_address=email_address, email_verified=True
        )

        _send_signup_alert(email_address)
        # self._client.admin_confirm_sign_up(
        #     UserPoolId=self._pool_id, Username=email_address
        # )

        # TODO: Confirm email address

        return self.login(Credentials(email_address, password))

    def force_verify_email(self, username: str):
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=username,
            UserAttributes=_make_long_form_attributes({"email_verified": "true"}),
        )


def _get_tokens_from_response(
    response: AdminInitiateAuthResponseTypeDef,
    existing_refresh_token: str | None = None,
):
    try:
        result = response["AuthenticationResult"]
    except KeyError:
        raise RuntimeError("Did not expect a challenge here")
    try:
        return Tokens(
            result["AccessToken"],
            existing_refresh_token
            if existing_refresh_token
            else result["RefreshToken"],
        )
    except KeyError:
        raise RuntimeError(f"Failed to auth, tokens not in response: {result}")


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
    def __init__(self, message: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.message = message


def _make_basic_authentication_header_value(*, client_id: str, client_secret: str):
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")
    return f"Basic {credentials}"


def _make_long_form_attributes(
    normal_dict: dict[str, str]
) -> list[AttributeTypeTypeDef]:
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]


def _send_signup_alert(email: str):
    send_notification(f"New PostDaddy signup: {email}")
