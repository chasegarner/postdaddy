from collections.abc import Mapping
from decimal import Decimal
import logging
from time import time
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from shared.date import get_iso_time_string_from_epoch
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.oauth import InitiateConnectionError, OauthAccountConnectionAdapter
from shared.principal import Principal, SimplePrincipal
from shared.thirdparty.redgifs.api import Redgifs, RedgifsUserInfoResponse, get_tokens
from shared.types import TOKEN_ROTATION_DIRECTIVE, SocialAccountTokenRotationRecord

logger: Final = logging.getLogger(__name__)


_SCOPES: Final = "read upload"
_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX: Final = "account_redgifs_"
_ACCOUNT_SETTINGS_SORT_KEY_PREFIX: Final = "settings_redgifs_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX: Final = "tokens_redgifs_"
_ONE_HOUR_IN_SECONDS: Final = 60 * 60
_FIVE_MINUTES_IN_SECONDS: Final = 60 * 5


_GrantType = Literal["authorization_code", "refresh_token"]


class RedgifsSecret(TypedDict):
    client_id: ReadOnly[str]
    client_secret: ReadOnly[str]


class _RedgifsAuthorizationResponseSuccess(TypedDict):
    state: ReadOnly[str]
    code: ReadOnly[str]


class _RedgifsAuthorizationResponseFailure(TypedDict):
    error: ReadOnly[str]


RedgifsAuthorizationResponse = (
    _RedgifsAuthorizationResponseSuccess | _RedgifsAuthorizationResponseFailure
)


class _RedgifsAuthorization(TypedDict):
    access_token: ReadOnly[str]
    access_token_expiry: ReadOnly[int | Decimal]
    refresh_token: ReadOnly[str]
    refresh_token_expiry: ReadOnly[int | Decimal]
    scope: ReadOnly[set[str]]
    expired: ReadOnly[bool]
    authorized: ReadOnly[bool]


class _RedgifsTokensRecord(_RedgifsAuthorization, SocialAccountTokenRotationRecord):
    pass


class _RedgifsSettingsRecord(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    sexuality: ReadOnly[str | None]
    default_tags: ReadOnly[list[str]]
    private: ReadOnly[bool]
    default_keep_audio: ReadOnly[bool]
    connected_reddit_accounts: ReadOnly[NotRequired[set[str]]]


class RawRedgifsUserInfoRecord(TypedDict):
    service: ReadOnly[Literal["redgifs"]]
    id: ReadOnly[str]
    sk: ReadOnly[str]
    username: ReadOnly[str]
    avatar: ReadOnly[str]
    url: ReadOnly[str]
    verified: ReadOnly[bool]
    expired: ReadOnly[bool]
    authorized: ReadOnly[bool]


class UserFacingRedgifsSettings(TypedDict):
    sexuality: ReadOnly[str | None]
    tags: ReadOnly[list[str]]
    private: ReadOnly[bool]
    keep_audio: ReadOnly[bool]
    linked_reddit_accounts: ReadOnly[list[str]]


class UserFacingRedgifAccountInfo(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    username: str
    avatar: str
    url: str
    verified: bool
    expired: bool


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
        self, response: Mapping[str, str]
    ) -> _RedgifsAuthorization:
        auth_response = cast(RedgifsAuthorizationResponse | None, response)

        if not auth_response:
            error_message = "bad-request"
            raise AuthorizationError(error_message)

        if (error := auth_response.get("error")) is not None:
            raise AuthorizationError(error)

        if code := response.get("code"):
            authorization = self._get_initial_authorization(code)
        else:
            error_message = "bad-request"
            raise AuthorizationError(error_message)

        return authorization

    def update_authorization_if_necessary(self, authorization: _RedgifsAuthorization):
        return self._rotate_tokens(authorization, always_rotate=False)

    def rotate_tokens(self, authorization: _RedgifsAuthorization):
        return self._rotate_tokens(authorization, always_rotate=True)

    def _rotate_tokens(
        self, authorization: _RedgifsAuthorization, *, always_rotate: bool
    ) -> _RedgifsAuthorization:
        is_refresh_token_expired = time() >= (
            authorization["refresh_token_expiry"] - _FIVE_MINUTES_IN_SECONDS
        )

        if is_refresh_token_expired:
            return {**authorization, "expired": True}

        if always_rotate:
            is_cached_access_token_expired = True
        else:
            is_cached_access_token_expired = time() >= (
                authorization["access_token_expiry"] - _FIVE_MINUTES_IN_SECONDS
            )

        if is_cached_access_token_expired:
            try:
                return self._get_updated_authorization(authorization["refresh_token"])
            except _AuthorizationRevokedError:
                return {**authorization, "authorized": False}

        return authorization

    def _get_initial_authorization(self, code: str):
        return self._get_authorization("authorization_code", code)

    def _get_updated_authorization(self, refresh_token: str):
        return self._get_authorization("refresh_token", refresh_token)

    def _get_authorization(self, grant_type: _GrantType, code_or_refresh_token: str):
        token_response = get_tokens(
            {
                "grant_type": grant_type,
                (
                    "code" if grant_type == "authorization_code" else "refresh_token"
                ): code_or_refresh_token,
                "redirect_uri": _make_redirect_url(self._api_endpoint),
                "client_id": self._secret["client_id"],
                "client_secret": self._secret["client_secret"],
            }
        )

        if grant_type == "refresh_token" and token_response is None:
            # I just assume that if "get_tokens" fails on a subsequent request, it must be because of authorization.
            # (ie: doesn't account for server errors from RG)
            raise _AuthorizationRevokedError
        elif token_response is None:
            error_message = "internal"
            raise AuthorizationError(error_message)

        authorization: _RedgifsAuthorization = {
            "access_token": token_response["access_token"],
            "access_token_expiry": int(time())
            + (token_response["expires_in"] - _ONE_HOUR_IN_SECONDS),
            "refresh_token": token_response["refresh_token"],
            "refresh_token_expiry": int(time())
            + (token_response["refresh_token_expires_in"] - _ONE_HOUR_IN_SECONDS),
            "scope": set(token_response["scope"].split()),
            "expired": False,
            "authorized": True,
        }

        return authorization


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

    def build_authorization(self, response: Mapping[str, str]):
        authorization_data = self._authorizer.create_new_authorization(response)

        if (state := response.get("state")) is None:
            error_message = "bad-request"
            raise AuthorizationError(error_message)

        principal = self._get_principal_from_state_id(state)

        return principal, authorization_data

    def complete_connection(
        self,
        principal: Principal,
        authorization_data: _RedgifsAuthorization,
        *,
        relink_only: bool = False,
    ):
        with Redgifs() as rg:
            user_information = rg.get_user_information(
                authorization_data["access_token"]
            )

        if not user_information:
            error_message = "internal"
            raise AuthorizationError(error_message)

        existing_settings = self._get_account_settings(
            principal, user_information["username"]
        )

        if not existing_settings and relink_only:
            error_message = "quota"
            raise AuthorizationError(error_message)

        self._write_user_info_to_accounts_table(
            principal,
            user_information,
        )
        self._write_tokens_to_accounts_table(
            principal, authorization_data, user_information["username"]
        )

        if existing_settings is None:
            self._write_default_settings_to_accounts_table(
                principal, user_information["username"]
            )

        return user_information["username"]

    def _get_principal_from_state_id(self, state: str):
        if not self._account_connection_adapter:
            error_message = "internal"
            raise AuthorizationError(error_message)

        principal = self._account_connection_adapter.get_principal_for_auth_id(state)
        if not principal:
            error_message = "expired-state"
            raise AuthorizationError(error_message)
        return principal

    def _write_user_info_to_accounts_table(
        self,
        principal: SimplePrincipal,
        user_info: RedgifsUserInfoResponse,
    ):
        user_record: RawRedgifsUserInfoRecord = {
            "service": "redgifs",
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_attributes_sort_key_string(user_info["username"]),
            "username": user_info["username"],
            "avatar": user_info["profileImageUrl"] or "",
            "url": user_info["url"],
            "verified": user_info["verified"],
            "expired": False,
            "authorized": True,
        }
        self._accounts_table_adapter.write(user_record)

    def _update_expiration_status_on_info_record(
        self,
        principal: SimplePrincipal,
        username: str,
        *,
        expired: bool,
        authorized: bool,
    ):
        self._accounts_table_adapter.update(
            _make_partition_key(principal),
            _make_attributes_sort_key(username),
            {"expired": expired, "authorized": authorized},
        )

    def _write_tokens_to_accounts_table(
        self,
        principal: SimplePrincipal,
        authorization: _RedgifsAuthorization,
        username: str,
    ):
        token_record: _RedgifsTokensRecord = {
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_tokens_sort_key_string(username),
            "username": username,
            "access_token": authorization["access_token"],
            "access_token_expiry": authorization["access_token_expiry"],
            "refresh_token": authorization["refresh_token"],
            "refresh_token_expiry": authorization["refresh_token_expiry"],
            "scope": authorization["scope"],
            "authorized": authorization["authorized"],
            "expired": authorization["expired"],
            "service": "redgifs",
            "token_expiry_date": get_iso_time_string_from_epoch(
                authorization["refresh_token_expiry"]
            ),
            "directive": TOKEN_ROTATION_DIRECTIVE,
        }

        self._accounts_table_adapter.write(token_record)

    def _write_default_settings_to_accounts_table(
        self, principal: SimplePrincipal, username: str
    ):
        settings_record: _RedgifsSettingsRecord = {
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_settings_sort_key_string(username),
            "default_keep_audio": False,
            "default_tags": [],
            "private": True,
            "sexuality": None,
        }
        self._accounts_table_adapter.write(settings_record)

    def get_connected_accounts(self, principal: SimplePrincipal):
        account_records = self._accounts_table_adapter.query(
            QueryArgsBuilder(partition_key=_make_partition_key(principal)).begins_with(
                _SORT_KEY_NAME, _ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX
            )
        )
        raw_accounts = cast(
            list[RawRedgifsUserInfoRecord], account_records.get("Items", [])
        )
        return [_make_user_facing_account_info(record) for record in raw_accounts]

    def get_info_for_account(self, principal: SimplePrincipal, username: str):
        record = self._get_info_for_account(principal, username)

        if not record:
            raise AuthorizationNotFoundError(username)

        return _make_user_facing_account_info(record)

    def _get_info_for_account(self, principal: SimplePrincipal, username: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_attributes_sort_key(username)
        )
        return cast(RawRedgifsUserInfoRecord | None, connection)

    def delete_connection(self, principal: SimplePrincipal, username: str):
        # TODO: Revoke tokens if RedGIFs supports this in the future
        account_settings = self._get_account_settings(principal, username)

        if not account_settings:
            raise AuthorizationNotFoundError(username)

        self._accounts_table_adapter.delete(
            _make_partition_key(principal),
            _make_attributes_sort_key(username),
        )
        self._accounts_table_adapter.delete(
            _make_partition_key(principal), _make_tokens_sort_key(username)
        )
        self._accounts_table_adapter.delete(
            _make_partition_key(principal), _make_settings_sort_key(username)
        )

    def get_access_token_for_account(self, principal: SimplePrincipal, username: str):
        connection = self._get_account_connection(principal, username)

        if connection is None:
            raise AuthorizationNotFoundError(username)

        if connection["expired"] or not connection["authorized"]:
            raise AuthorizationExpiredError(username)

        updated_authorization = self._authorizer.update_authorization_if_necessary(
            connection
        )

        # If "updated_authorization" is not the same dictionary as "connection"
        if updated_authorization is not connection:
            self._write_tokens_to_accounts_table(
                principal, updated_authorization, connection["username"]
            )
            self._update_expiration_status_on_info_record(
                principal,
                username,
                expired=updated_authorization["expired"],
                authorized=updated_authorization["authorized"],
            )
            if (
                updated_authorization["expired"]
                or not updated_authorization["authorized"]
            ):
                raise AuthorizationExpiredError(username)
            authorization = updated_authorization
        else:
            authorization = connection

        return authorization["access_token"]

    def _get_account_connection(self, principal: SimplePrincipal, username: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_tokens_sort_key(username)
        )
        return cast(_RedgifsTokensRecord | None, connection)

    def get_settings_for_account(self, principal: SimplePrincipal, username: str):
        settings = self._get_account_settings(principal, username)

        if not settings:
            raise AuthorizationNotFoundError(username)

        return _make_user_facing_settings(settings)

    def _get_account_settings(self, principal: SimplePrincipal, username: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_settings_sort_key(username)
        )
        return cast(_RedgifsSettingsRecord | None, connection)

    def rotate_refresh_token(self, principal: SimplePrincipal, username: str):
        connection = self._get_account_connection(principal, username)

        if connection is None:
            raise AuthorizationNotFoundError(username)

        if connection["expired"] or not connection["authorized"]:
            return

        updated_authorization = self._authorizer.rotate_tokens(connection)

        self._write_tokens_to_accounts_table(
            principal, updated_authorization, connection["username"]
        )
        self._update_expiration_status_on_info_record(
            principal,
            username,
            expired=updated_authorization["expired"],
            authorized=updated_authorization["authorized"],
        )

    def connect_reddit_account(
        self,
        principal: SimplePrincipal,
        redgifs_username: str,
        case_sensitive_reddit_username: str,
    ):
        self._accounts_table_adapter.update_string_set(
            _make_partition_key(principal),
            _make_settings_sort_key(redgifs_username),
            "connected_reddit_accounts",
            {case_sensitive_reddit_username},
            None,
        )

    def disconnect_reddit_account(
        self,
        principal: SimplePrincipal,
        redgifs_username: str,
        case_sensitive_reddit_username: str,
    ):
        self._accounts_table_adapter.update_string_set(
            _make_partition_key(principal),
            _make_settings_sort_key(redgifs_username),
            "connected_reddit_accounts",
            None,
            {case_sensitive_reddit_username},
        )


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": _make_partition_key_string(principal)}


def _make_partition_key_string(principal: SimplePrincipal):
    return principal.entity_id


def _make_tokens_sort_key(username: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_tokens_sort_key_string(username)}


def _make_tokens_sort_key_string(username: str):
    return f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{username.lower()}"


def _make_attributes_sort_key(username: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_attributes_sort_key_string(username)}


def _make_attributes_sort_key_string(username: str):
    return f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{username.lower()}"


def _make_settings_sort_key(username: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_settings_sort_key_string(username)}


def _make_settings_sort_key_string(username: str):
    return f"{_ACCOUNT_SETTINGS_SORT_KEY_PREFIX}{username.lower()}"


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/redgifs/interactive/accept-connection"


def _make_user_facing_account_info(record: RawRedgifsUserInfoRecord):
    account_info: UserFacingRedgifAccountInfo = {
        "username": record["username"],
        "avatar": record["avatar"],
        "url": record["url"],
        "verified": record["verified"],
        "expired": record["expired"],
    }
    return account_info


def _make_user_facing_settings(record: _RedgifsSettingsRecord):
    linked_reddit_accounts = record.get("connected_reddit_accounts")
    if linked_reddit_accounts is None:
        reddit_account_list = []
    else:
        reddit_account_list = sorted(linked_reddit_accounts)
    settings: UserFacingRedgifsSettings = {
        "sexuality": record["sexuality"],
        "tags": record["default_tags"],
        "private": record["private"],
        "keep_audio": record["default_keep_audio"],
        "linked_reddit_accounts": reddit_account_list,
    }
    return settings


class AuthorizationError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class AuthorizationExpiredError(Exception):
    def __init__(self, username: str, *args: Any, **kwargs: Any):
        super().__init__(
            f"Authorization for RedGIFs account {username} is expired or deauthorized",
            *args,
            **kwargs,
        )


class _AuthorizationRevokedError(Exception):
    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__(
            "Authorization for RedGIFs account was revoked", *args, **kwargs
        )


class AuthorizationNotFoundError(Exception):
    def __init__(self, username: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.message = f"RedGIFs account for {username} wasn't found"


class AccountInUseError(Exception):
    def __init__(
        self, username: str, reddit_accounts: frozenset[str], *args: Any, **kwargs: Any
    ):
        super().__init__(
            f"RedGIFs account for {username} is in use by the following Reddit account{'' if len(reddit_accounts) == 1 else 's'}: {list(reddit_accounts)}",
            *args,
            **kwargs,
        )
