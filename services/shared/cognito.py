import base64
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
import hashlib
import hmac
import json
import logging
import secrets
import string
from typing import Any, TypedDict, cast

import boto3
from botocore import exceptions
import httpx
import jwt
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_cognito_idp.type_defs import (
    AdminGetUserResponseTypeDef,
    AdminInitiateAuthResponseTypeDef,
    AttributeTypeTypeDef,
    GetUserResponseTypeDef,
    UserTypeTypeDef,
)

from authenticator.model import Credentials, Tokens
from shared.error import InvalidInputError, PreconditionError, RateLimitError
from shared.id_builder import IdBuilder

ADMIN_ATTRIBUTE_NAME = "custom:admin"
USER_ID_ATTRIBUTE_NAME = "custom:uid"
SPOOFER_ATTRIBUTE_NAME = "custom:spoofer"


class SuccessTokenReponse(TypedDict):
    access_token: str
    refresh_token: str
    token_type: str
    expires_in: int


class ErrorTokenResponse(TypedDict):
    error: str


class _KnownUserAttributesBase(
    TypedDict(
        "_DifficultAttributeNames",
        {"custom:admin": str, "custom:spoofer": str, "custom:uid": str},
    ),
    total=False,
):
    name: str
    email_verified: str
    identities: str


class KnownUserAttributes(_KnownUserAttributesBase):
    email: str
    sub: str


TokenResponse = SuccessTokenReponse | ErrorTokenResponse


logger = logging.getLogger(__name__)


class HighLevelCognitoClient:
    def __init__(
        self,
        pool_id: str,
    ):
        self._client: CognitoIdentityProviderClient = boto3.client("cognito-idp")  # type: ignore
        self._pool_id = pool_id

    def delete_user(self, username: str, unique_user_id: str):
        self._client.admin_delete_user(UserPoolId=self._pool_id, Username=username)

    def update_user_attributes(self, auth_token: str, attributes: dict[str, str]):
        return self._client.update_user_attributes(
            AccessToken=auth_token,
            UserAttributes=_prepare_attributes_for_insertion(attributes, auth_token),
        )

    # This should not be used for a new use case. It's only here because the only way
    # to verify an email address is via the AdminUpdateUserAttributes operation.
    # UpdateUserAttributes fails with the error: "Cannot modify the non-mutable attribute email_verified"
    def update_user_attributes_via_username(
        self, username: str, attributes: dict[str, str]
    ):
        return self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=username,
            UserAttributes=_prepare_attributes_for_insertion(attributes, username),
        )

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

    def update_user_password(
        self, auth_token: str, previous_password: str, new_password: str
    ):
        with self._handle_password_change_exceptions(
            old_password_is_empty=previous_password == "",
            password_is_empty=new_password == "",
        ):
            return self._client.change_password(
                PreviousPassword=previous_password,
                ProposedPassword=new_password,
                AccessToken=auth_token,
            )

    @contextmanager
    def _handle_password_change_exceptions(
        self, *, old_password_is_empty: bool, password_is_empty: bool
    ):
        try:
            yield
        except (
            self._client.exceptions.InvalidPasswordException,
            exceptions.ParamValidationError,
        ):
            if old_password_is_empty and password_is_empty:
                raise InvalidInputError("Old password and new password cannot be empty")
            elif old_password_is_empty:
                raise InvalidInputError("Old password cannot be empty")
            elif password_is_empty:
                raise InvalidInputError("Password cannot be empty")
            raise InvalidInputError("Password too simple")
        except self._client.exceptions.NotAuthorizedException:
            raise InvalidInputError("Old password is incorrect")
        except self._client.exceptions.LimitExceededException:
            raise RateLimitError(
                "Too many password change requests in too short a period of time",
            )
        except Exception:
            logger.exception(
                "An unhandled error occurred while updating a user's password"
            )
            raise

    def update_user_password_via_username(self, username: str, new_password: str):
        with self._handle_password_change_exceptions(
            old_password_is_empty=False, password_is_empty=new_password == ""
        ):
            return self._client.admin_set_user_password(
                UserPoolId=self._pool_id,
                Username=username,
                Password=new_password,
                Permanent=True,
            )

    def force_verify_email(self, username: str):
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=username,
            UserAttributes=_make_long_form_attributes({"email_verified": "true"}),
        )

    def get_user(self, auth_token: str):
        user_attributes = self._get_user_attributes(auth_token)
        if user_attributes is None:
            return None
        return self._make_user(user_attributes)

    def get_user_via_username(self, username: str):
        user_attributes = self._get_user_attributes_via_username(username)
        if user_attributes is None:
            return None
        return self._make_user(user_attributes)

    def _make_user(self, flattened_attributes: KnownUserAttributes):
        try:
            return User(
                id=flattened_attributes[USER_ID_ATTRIBUTE_NAME],
                sub=flattened_attributes["sub"],
                email=flattened_attributes["email"],
                cognito_email_verified=flattened_attributes.get("email_verified")
                == "true",
                provider=_get_provider(flattened_attributes),
                name=flattened_attributes.get("name"),
                admin=flattened_attributes.get(ADMIN_ATTRIBUTE_NAME, "false") == "true",
                spoofer=flattened_attributes.get(SPOOFER_ATTRIBUTE_NAME, "false")
                == "true",
            )
        except KeyError:
            # If the UID isn't assigned by the time the application is loaded, it ends up here...
            raise PreconditionError(
                "Failed to resolve attributes for the current user",
            )

    def _get_user_attributes(self, auth_token: str) -> KnownUserAttributes | None:
        return self._handle_get_attributes(
            lambda: self._client.get_user(AccessToken=auth_token)
        )

    def _get_user_attributes_via_username(
        self, sub_or_username: str
    ) -> KnownUserAttributes | None:
        return self._handle_get_attributes(
            lambda: self._client.admin_get_user(
                UserPoolId=self._pool_id, Username=sub_or_username
            )
        )

    def _handle_get_attributes(
        self,
        cb: Callable[[], AdminGetUserResponseTypeDef | GetUserResponseTypeDef],
    ):
        try:
            response = cb()
        except self._client.exceptions.UserNotFoundException:
            return None
        except self._client.exceptions.NotAuthorizedException:
            raise UserNotAuthorizedError
        except self._client.exceptions.TooManyRequestsException:
            raise UserRateLimitedError
        except Exception:
            logger.exception("Failed to lookup user")
            raise
        attributes = response["UserAttributes"]
        return _make_short_form_attributes(attributes)

    def is_email_available(self, username: str):
        response = self._client.list_users(
            UserPoolId=self._pool_id, Limit=1, Filter=f'email = "{username}"'
        )
        return len(response["Users"]) == 0

    def does_user_exist(self, username: str):
        try:
            self._client.admin_get_user(UserPoolId=self._pool_id, Username=username)
        except self._client.exceptions.UserNotFoundException:
            return False
        return True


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
        user_id = id_builder.get_unique_id()
        self._client.admin_update_user_attributes(
            UserPoolId=self._pool_id,
            Username=credentials.username,
            UserAttributes=_make_long_form_attributes(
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
            response = httpx.post(
                self.token_endpoint, headers=headers, data=data, timeout=5
            )
            if response.status_code >= 400:
                logger.error(
                    "Got a %s status from the token endpoint, response %s",
                    response.status_code,
                    response.text,
                )
                raise RuntimeError("Failed to retrieve token for login")
            try:
                token_data: TokenResponse = response.json()
            except json.JSONDecodeError:
                logger.error(
                    "Failed to decode a response from the token endpoint as JSON, data %s",
                    response.text,
                )
                raise RuntimeError("Failed to retrieve token for login")
        except httpx.TimeoutException:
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

    def create_native_user_and_link_social_account(
        self, email_address: str, provider_username: str, id_builder: IdBuilder
    ):
        tokens, unique_user_id = self._create_native_user(email_address, id_builder)
        self.link_social_account(email_address, provider_username)
        return tokens, unique_user_id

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
        unique_user_id = id_builder.get_unique_id()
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

        return self.login(Credentials(email_address, password)), unique_user_id


@dataclass(frozen=True)
class User:
    id: str
    sub: str
    email: str
    cognito_email_verified: bool
    provider: str
    name: str | None = None
    admin: bool = False
    spoofer: bool = False

    def can_spoof(self):
        return self.spoofer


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
    credentials = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode(
        "ascii"
    )
    return f"Basic {credentials}"


def _get_provider(flattened_attributes: KnownUserAttributes):
    identities = flattened_attributes.get("identities", "")
    if not identities or len(identities) == 0 or identities == "[]":
        return "native"
    identities_list = json.loads(identities)
    return identities_list[0]["providerName"]


def _make_short_form_attributes(long_form_attributes: list[AttributeTypeTypeDef]):
    return cast(
        KnownUserAttributes,
        {item["Name"]: item.get("Value", "") for item in long_form_attributes},
    )


def _prepare_attributes_for_insertion(attributes: dict[str, str], accessor: str):
    sanitized_attributes = _sanitize_attributes(attributes, accessor)
    return _make_long_form_attributes(sanitized_attributes)


def _make_long_form_attributes(
    normal_dict: dict[str, str]
) -> list[AttributeTypeTypeDef]:
    return [{"Name": key, "Value": value} for key, value in normal_dict.items()]


def _sanitize_attributes(attributes: dict[str, str], accessor: str):
    new_attributes = dict(attributes)
    try:
        del new_attributes[SPOOFER_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set spoofer', accessor
        )
    try:
        del new_attributes[USER_ID_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set uid', accessor
        )
    try:
        del new_attributes[ADMIN_ATTRIBUTE_NAME]
    except KeyError:
        pass
    else:
        logger.critical(
            'For token/username "%s" an attempt was made to set spoofer', accessor
        )
    return new_attributes


class UserPoolError(Exception):
    pass


class UserNotAuthorizedError(UserPoolError):
    pass


class UserRateLimitedError(UserPoolError):
    pass
