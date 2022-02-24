import base64
import hashlib
import hmac

import boto3
from mypy_boto3_cognito_idp import CognitoIdentityProviderClient
from mypy_boto3_cognito_idp.type_defs import AdminInitiateAuthResponseTypeDef

from .types import Credentials, Tokens  # Auto typing didn't work for some reason


class HighLevelCognitoClient:
    def __init__(self, pool_id: str, client_id: str, client_secret: str):
        self._client: CognitoIdentityProviderClient
        self._client = boto3.client("cognito-idp")  # type: ignore
        self._pool_id = pool_id
        self._client_id = client_id
        self._client_secret = client_secret

    def sign_up(self, credentials: Credentials):
        secret_hash = _make_secret_hash(
            self._client_secret, self._client_id, credentials.username
        )
        self._client.sign_up(
            ClientId=self._client_id,
            Username=credentials.username,
            Password=credentials.password,
            SecretHash=secret_hash,
        )
        self._client.admin_confirm_sign_up(
            UserPoolId=self._pool_id, Username=credentials.username
        )

    def login(self, credentials: Credentials):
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
        # Return challenge info if received, else tokens
        return _get_tokens_from_response(response)

    def refresh_token(self, refresh_token: str):
        response = self._client.admin_initiate_auth(
            AuthFlow="REFRESH_TOKEN_AUTH",
            ClientId=self._client_id,
            UserPoolId=self._pool_id,
        )
        return _get_tokens_from_response(response)

    def revoke_token(self, refresh_token: str):
        self._client.revoke_token(
            Token=refresh_token,
            ClientId=self._client_id,
            ClientSecret=self._client_secret,
        )


def _get_tokens_from_response(response: AdminInitiateAuthResponseTypeDef):
    try:
        result = response["AuthenticationResult"]
    except KeyError:
        raise RuntimeError("Did not expect a challenge here")
    try:
        return Tokens(result["AccessToken"], result["RefreshToken"], result["IdToken"])
    except KeyError:
        raise RuntimeError("Failed to auth, tokens not in response")


def _make_secret_hash(client_secret: str, client_id: str, username: str):
    h = hmac.new(
        client_secret.encode("utf-8"),
        (username + client_id).encode("utf-8"),
        hashlib.sha256,
    )
    digest = h.digest()
    return base64.b64encode(digest).decode()
