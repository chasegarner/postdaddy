from decimal import Decimal
import logging
from time import time
from typing import Any, Literal, TypedDict, cast

import requests

from shared.dynamo import DynamoAdapter
from shared.oauth import InitiateConnectionError, OauthAccountConnectionAdapter
from shared.principal import Principal

logger = logging.getLogger(__name__)


_ACCESS_TOKEN_ENDPOINT = "https://api.redgifs.com/v2/oauth/token"
_USER_INFORMATION_ENDPOINT = "https://api.redgifs.com/v1/me"
_SCOPES = "read upload"
_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX = "redgifs_account_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX = "redgifs_tokens_"


_GrantType = Literal["authorization_code", "refresh_token"]


class RedgifsSecret(TypedDict):
    client_id: str
    client_secret: str


class _RedgifsAuthorizationResponseSuccess(TypedDict):
    state: str
    code: str


class _RedgifsAuthorizationResponseFailure(TypedDict):
    state: str
    error: str


RedgifsAuthorizationResponse = (
    _RedgifsAuthorizationResponseSuccess | _RedgifsAuthorizationResponseFailure
)


class _RedgifsAccessTokenResponse(TypedDict):
    token_type: Literal["Bearer"]
    scope: str
    access_token: str
    expires_in: int
    refresh_token: str
    refresh_token_expires_in: int


class _RedgifsUserInfoResponse(TypedDict):
    creationtime: int
    description: str | None
    email: str
    followers: int
    following: int
    gifs: int
    name: str
    poster: str | None
    preferences: list[str]
    preview: str | None
    profileImageUrl: str | None
    profileUrl: str
    publishedCollections: int
    publishedGifs: int
    roles: None
    status: str
    subscription: int
    thumbnail: str | None
    totalGifs: int
    url: str
    username: str
    verified: bool
    views: int


class _RedgifsTokensRecord(TypedDict):
    entity_id: str
    sk: str
    account_name: str
    access_token: str
    access_token_expiry: int | Decimal
    refresh_token: str
    scope: set[str]
    linked: bool


class _RedgifsUserInfoRecord(TypedDict):
    entity_id: str
    sk: str
    account_name: str
    avatar: str
    profile_url: str
    verified: bool


class RedgifsConnectionsAccessor:
    def __init__(
        self,
        *,
        social_accounts_table_adapter: DynamoAdapter,
        own_base_api_endpoint: str,
        redgifs_secret: RedgifsSecret,
        account_connection_adapter: OauthAccountConnectionAdapter | None = None,
    ):
        self._accounts_table_adapter = social_accounts_table_adapter
        self._api_endpoint = own_base_api_endpoint
        self._secret = redgifs_secret
        self._account_connection_adapter = account_connection_adapter

    def initiate_account_connection(self, principal: Principal):
        if not self._account_connection_adapter:
            raise InitiateConnectionError
        auth_id = self._account_connection_adapter.write_auth_id_for_principal(
            principal
        )
        return f"https://www.redgifs.com/authorize?response_type=code&client_id={self._secret['client_id']}&state={auth_id}&scope={_SCOPES}&redirect_uri={_make_redirect_url(self._api_endpoint)}"

    def complete_connection(
        self, principal: Principal, response: RedgifsAuthorizationResponse
    ):
        if "error" in response:
            response = cast(_RedgifsAuthorizationResponseFailure, response)
            raise AccountConnectionError(response["error"])

        if code := response.get("code"):
            token_response = self._get_initial_tokens(code)
        else:
            raise AccountConnectionError("no-code")

        if token_response is None:
            raise AccountConnectionError("internal")

        user_information = _get_user_information(token_response["access_token"])

        if not user_information:
            raise AccountConnectionError("user-retrieval")

        self._write_tokens_to_accounts_table(
            principal, token_response, user_information
        )

        return user_information["username"]

    def _get_initial_tokens(self, code: str):
        return self._get_tokens("authorization_code", code)

    def _get_new_access_token(self, refresh_token: str):
        return self._get_tokens("refresh_token", refresh_token)

    def _get_tokens(
        self, grant_type: _GrantType, code_or_refresh_token: str
    ) -> _RedgifsAccessTokenResponse | None:
        body = f"grant_type={grant_type}&code={code_or_refresh_token}&redirect_uri={_make_redirect_url(self._api_endpoint)}&client_id={self._secret['client_id']}&client_secret={self._secret['client_secret']}"
        try:
            response = requests.post(
                _ACCESS_TOKEN_ENDPOINT,
                data=body,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                timeout=5,
            )

        except requests.Timeout:
            logger.error("Request to the %s endpoint timed out", _ACCESS_TOKEN_ENDPOINT)
            return None
        if response.status_code >= 400:
            logger.error(
                "Received a %s code from the %s endpoint, response %s",
                response.status_code,
                _ACCESS_TOKEN_ENDPOINT,
                response.text,
            )
            return None
        try:
            token_payload = response.json()
        except requests.JSONDecodeError:
            logger.error(
                "Response from the %s endpoint is not valid JSON, code %s, response %s",
                _ACCESS_TOKEN_ENDPOINT,
                response.status_code,
                response.text,
            )
            return None

        return cast(_RedgifsAccessTokenResponse, token_payload)

    def _write_tokens_to_accounts_table(
        self,
        principal: Principal,
        tokens: _RedgifsAccessTokenResponse,
        user_info: _RedgifsUserInfoResponse,
    ):
        token_record: _RedgifsTokensRecord = {
            _PARTITION_KEY_NAME: principal.entity_id,
            _SORT_KEY_NAME: f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{user_info['username'].lower()}",
            "account_name": user_info["username"],
            "access_token": tokens["access_token"],
            "access_token_expiry": int(time()) + (tokens["expires_in"] - (60 * 60)),
            "refresh_token": tokens["refresh_token"],
            "scope": set(tokens["scope"].split()),
            "linked": True,
        }
        user_record: _RedgifsUserInfoRecord = {
            _PARTITION_KEY_NAME: principal.entity_id,
            _SORT_KEY_NAME: f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{user_info['username'].lower()}",
            "account_name": user_info["username"],
            "avatar": user_info["profileImageUrl"] or "",
            "profile_url": user_info["url"],
            "verified": user_info["verified"],
        }
        self._accounts_table_adapter.write(token_record)
        self._accounts_table_adapter.write(user_record)


def _get_user_information(access_token: str):
    try:
        response = requests.get(
            _USER_INFORMATION_ENDPOINT,
            headers={
                "Authorization": f"Bearer {access_token}",
            },
            timeout=5,
        )
    except requests.Timeout:
        logger.error("Request for Redgifs user info timed out")
        return None

    if response.status_code >= 400:
        logger.error(
            "Received status code %s for Redgifs user info request: %s",
            response.status_code,
            response.text,
        )
        return None

    try:
        payload = response.json()
    except requests.JSONDecodeError:
        logger.error(
            "Failed to decode JSON for Redgifs user info request: %s", response.text
        )
        return None

    return cast(_RedgifsUserInfoResponse, payload)


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/redgifs/interactive/accept-connection"


class AccountConnectionError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
