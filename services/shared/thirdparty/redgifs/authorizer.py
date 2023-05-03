from decimal import Decimal
import logging
from time import time
from typing import Any, Literal, TypedDict, cast

from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.oauth import InitiateConnectionError, OauthAccountConnectionAdapter
from shared.principal import Principal
from shared.thirdparty.redgifs.api import Redgifs, RedgifsUserInfoResponse, get_tokens

logger = logging.getLogger(__name__)


_SCOPES = "read upload"
_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX = "redgifs_account_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX = "redgifs_tokens_"
_ONE_HOUR_IN_SECONDS = 60 * 60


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


class _RedgifsAuthorization(TypedDict):
    access_token: str
    access_token_expiry: int | Decimal
    refresh_token: str
    refresh_token_expiry: int | Decimal
    scope: set[str]


class _RedgifsTokensRecord(_RedgifsAuthorization):
    entity_id: str
    sk: str
    username: str
    linked: bool


class _RedgifsUserInfoRecord(TypedDict):
    entity_id: str
    sk: str
    username: str
    avatar: str
    url: str
    verified: bool


class UserFacingRedgifAccountInfo(TypedDict):
    username: str
    avatar: str
    url: str
    verified: bool
    # last_connected
    # expires_on


class RedgifsAuthorizer:
    def __init__(
        self,
        *,
        redgifs_secret: RedgifsSecret,
        own_base_api_endpoint: str,
    ):
        self._secret = redgifs_secret
        self._api_endpoint = own_base_api_endpoint

    def create_authorization_link(self, state: str):
        return f"https://www.redgifs.com/authorize?response_type=code&client_id={self._secret['client_id']}&state={state}&scope={_SCOPES}&redirect_uri={_make_redirect_url(self._api_endpoint)}"

    def create_new_authorization(
        self, response: RedgifsAuthorizationResponse
    ) -> _RedgifsAuthorization:
        if "error" in response:
            response = cast(_RedgifsAuthorizationResponseFailure, response)
            raise AuthorizationError(response["error"])

        if code := response.get("code"):
            token_response = self._get_initial_tokens(code)
        else:
            raise AuthorizationError("no-code")

        if token_response is None:
            raise AuthorizationError("internal")

        authorization: _RedgifsAuthorization = {
            "access_token": token_response["access_token"],
            "access_token_expiry": int(time())
            + (token_response["expires_in"] - _ONE_HOUR_IN_SECONDS),
            "refresh_token": token_response["refresh_token"],
            "refresh_token_expiry": int(time())
            + (token_response["refresh_token_expires_in"] - _ONE_HOUR_IN_SECONDS),
            "scope": set(token_response["scope"].split()),
        }

        return authorization

    def _get_initial_tokens(self, code: str):
        return self._get_tokens("authorization_code", code)

    def _get_new_access_token(self, refresh_token: str):
        return self._get_tokens("refresh_token", refresh_token)

    def _get_tokens(self, grant_type: _GrantType, code_or_refresh_token: str):
        return get_tokens(
            {
                "grant_type": grant_type,
                "code": code_or_refresh_token,
                "redirect_uri": _make_redirect_url(self._api_endpoint),
                "client_id": self._secret["client_id"],
                "client_secret": self._secret["client_secret"],
            }
        )

    def get_access_token(self):
        pass


class RedgifsConnectionsAccessor:
    def __init__(
        self,
        *,
        social_accounts_table_adapter: DynamoAdapter,
        authorizer: RedgifsAuthorizer,
        account_connection_adapter: OauthAccountConnectionAdapter | None = None,
    ):
        self._accounts_table_adapter = social_accounts_table_adapter
        self._authorizer = authorizer
        self._account_connection_adapter = account_connection_adapter

    def initiate_account_connection(self, principal: Principal):
        if not self._account_connection_adapter:
            raise InitiateConnectionError
        auth_id = self._account_connection_adapter.write_auth_id_for_principal(
            principal
        )
        return self._authorizer.create_authorization_link(auth_id)

    def complete_connection(
        self, principal: Principal, response: RedgifsAuthorizationResponse
    ):
        # TODO: I should probably build the principal in here using the auth ID rather than
        # using the catch-all auth ID pattern I use now.
        authorization_data = self._authorizer.create_new_authorization(response)

        with Redgifs(lambda: authorization_data["access_token"]) as rg:
            user_information = rg.get_user_information()

        if not user_information:
            raise AuthorizationError("user-retrieval")

        self._write_tokens_to_accounts_table(
            principal, authorization_data, user_information
        )

        return user_information["username"]

    def _write_tokens_to_accounts_table(
        self,
        principal: Principal,
        authorization: _RedgifsAuthorization,
        user_info: RedgifsUserInfoResponse,
    ):
        token_record: _RedgifsTokensRecord = {
            _PARTITION_KEY_NAME: principal.entity_id,
            _SORT_KEY_NAME: f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{user_info['username'].lower()}",
            "username": user_info["username"],
            "access_token": authorization["access_token"],
            "access_token_expiry": authorization["access_token_expiry"],
            "refresh_token": authorization["refresh_token"],
            "refresh_token_expiry": authorization["refresh_token_expiry"],
            "scope": authorization["scope"],
            "linked": True,
        }
        user_record: _RedgifsUserInfoRecord = {
            _PARTITION_KEY_NAME: principal.entity_id,
            _SORT_KEY_NAME: f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{user_info['username'].lower()}",
            "username": user_info["username"],
            "avatar": user_info["profileImageUrl"] or "",
            "url": user_info["url"],
            "verified": user_info["verified"],
        }
        self._accounts_table_adapter.write(token_record)
        self._accounts_table_adapter.write(user_record)

    def get_connected_accounts(self, principal: Principal):
        account_records = self._accounts_table_adapter.query(
            QueryArgsBuilder(
                partition_key={
                    "name": _PARTITION_KEY_NAME,
                    "value": principal.entity_id,
                }
            ).begins_with(_SORT_KEY_NAME, _ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX)
        )
        raw_accounts = cast(
            list[_RedgifsUserInfoRecord], account_records.get("Items", [])
        )
        return [_make_user_facing_account_info(record) for record in raw_accounts]

    def delete_connection(self, principal: Principal, username: str):
        # TODO: Revoke tokens if RedGIFs supports this in the future
        self._accounts_table_adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": principal.entity_id},
            {
                "name": _SORT_KEY_NAME,
                "value": f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{username.lower()}",
            },
        )
        self._accounts_table_adapter.delete(
            {"name": _PARTITION_KEY_NAME, "value": principal.entity_id},
            {
                "name": _SORT_KEY_NAME,
                "value": f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{username.lower()}",
            },
        )


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/redgifs/interactive/accept-connection"


def _make_user_facing_account_info(record: _RedgifsUserInfoRecord):
    account_info: UserFacingRedgifAccountInfo = {
        "username": record["username"],
        "avatar": record["avatar"],
        "url": record["url"],
        "verified": record["verified"],
    }
    return account_info


class AuthorizationError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
