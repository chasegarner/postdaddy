from collections.abc import Mapping
from decimal import Decimal
import logging
from time import time
from typing import Any, Final, Literal, ReadOnly, TypedDict, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.oauth import OauthAccountConnectionAdapter
from shared.principal import Principal, SimplePrincipal
from shared.tiktok.api import (
    TikTokAccessTokenResponseSuccess,
    TikTokAdapter,
    TikTokResponseError,
    TikTokSecret,
    TikTokUserInfo,
)

# TODO: Update user info when updating access token in case a user changes their info


logger: Final = logging.getLogger(__name__)

_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX: Final = "account_tiktok_"
_ACCOUNT_SETTINGS_SORT_KEY_PREFIX: Final = "settings_tiktok_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX: Final = "tokens_tiktok_"
_FIVE_MINUTES_IN_SECONDS: Final = 60 * 5


class _TikTokAuthorizationResponseSuccess(TypedDict):
    code: ReadOnly[str]
    scopes: ReadOnly[str]
    state: ReadOnly[str]


class _TikTokAuthorizationResponseFailure(TypedDict):
    error: ReadOnly[str]
    error_description: ReadOnly[str]


_TikTokAuthorizationResponse = (
    _TikTokAuthorizationResponseSuccess | _TikTokAuthorizationResponseFailure
)


class _TikTokAuthorization(TypedDict):
    access_token: ReadOnly[str]
    access_token_expiry: ReadOnly[int | Decimal]
    refresh_token: ReadOnly[str]
    refresh_token_expiry: ReadOnly[int | Decimal]
    scope: ReadOnly[set[str]]
    expired: ReadOnly[bool]
    authorized: ReadOnly[bool]


class _TikTokTokensRecord(_TikTokAuthorization):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    open_id: ReadOnly[str]
    service: ReadOnly[Literal["tiktok"]]
    directive: ReadOnly[
        Literal["tiktok_expiry_warning"]
    ]  # TODO: Send an email when refresh_token is 1 month from expiration


class _TikTokSettingsRecord(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]


class TikTokAccountInfoRecord(TypedDict):
    service: ReadOnly[Literal["tiktok"]]
    id: ReadOnly[str]
    sk: ReadOnly[str]
    open_id: ReadOnly[str]
    display_name: ReadOnly[str]
    avatar: ReadOnly[str]
    url: ReadOnly[str]
    ## DUNNO if I need all these
    verified: ReadOnly[bool]
    expired: ReadOnly[bool]
    authorized: ReadOnly[bool]


class UserFacingTikTokAccountInfo(TypedDict):
    id: ReadOnly[str]
    name: ReadOnly[str]
    avatar: ReadOnly[str]
    url: ReadOnly[str]
    verified: ReadOnly[bool]
    expired: ReadOnly[bool]
    authorized: ReadOnly[bool]


class TikTokAuthorizer:
    _REQUESTED_SCOPES = "user.info.basic,video.publish,video.upload"

    def __init__(
        self,
        *,
        tiktok_adapter: TikTokAdapter,
        secret: TikTokSecret,
        own_base_api_endpoint: str,
    ):
        self._tiktok_adapter = tiktok_adapter
        self._secret = secret
        self._api_endpoint = own_base_api_endpoint

    def create_authorization_link(self, state: str):
        return f"https://www.tiktok.com/v2/auth/authorize/?client_key={self._secret['key']}&response_type=code&scope={self._REQUESTED_SCOPES}&redirect_uri={_make_redirect_url(self._api_endpoint)}&state={state}"

    def build_authorization_using_code(self, response: Mapping[str, str]):
        auth_response = cast(_TikTokAuthorizationResponse | None, response)

        if not auth_response:
            error_message = "application_error"
            logger.critical(
                "Failed to trycast the OAuth authorization code response from TikTok; payload is %s",
                response,
            )
            raise AuthorizationError(error_message)

        if "error" in auth_response:
            error = auth_response["error"]
            error_description = auth_response.get("error_description")
            logger.error(
                "TikTok authorization request failed; error: %s; description: %s",
                error,
                error_description,
            )
            raise AuthorizationError(error)

        expected_redirect_uri = _make_redirect_url(self._api_endpoint)

        try:
            token_response = self._tiktok_adapter.get_authorization_data_using_code(
                auth_response["code"], expected_redirect_uri
            )
        except TikTokResponseError as e:
            logger.error(
                "Failed to authorize account with TikTok; error %e; description %e",
                e.error,
                e.error_description,
            )
            raise AuthorizationError(e.error) from e
        except Exception as e:
            logger.exception("Unhandled exception connecting a TikTok account")
            error_message = "application_error"
            raise AuthorizationError(error_message) from e

        return self._build_authorization(token_response)

    def update_authorization_if_necessary(
        self, existing_authorization: _TikTokAuthorization
    ):
        return self._rotate_tokens(existing_authorization, always_rotate=False)

    def rotate_tokens(self, existing_authorization: _TikTokAuthorization):
        return self._rotate_tokens(existing_authorization, always_rotate=True)

    def _rotate_tokens(
        self, existing_authorization: _TikTokAuthorization, *, always_rotate: bool
    ) -> _TikTokAuthorization:
        is_refresh_token_expired = time() >= (
            existing_authorization["refresh_token_expiry"] - _FIVE_MINUTES_IN_SECONDS
        )

        if is_refresh_token_expired:
            return {**existing_authorization, "expired": True}

        if always_rotate:
            is_cached_access_token_expired = True
        else:
            is_cached_access_token_expired = time() >= (
                existing_authorization["access_token_expiry"] - _FIVE_MINUTES_IN_SECONDS
            )

        if is_cached_access_token_expired:
            try:
                return self._get_updated_authorization(
                    existing_authorization["refresh_token"]
                )
            except ReauthorizationError:
                return {**existing_authorization, "authorized": False}

        return existing_authorization

    def _get_updated_authorization(self, refresh_token: str):
        # TODO: I just assume any error here is a revoked authorization
        try:
            auth_response = (
                self._tiktok_adapter.get_authorization_data_using_refresh_token(
                    refresh_token
                )
            )
        except TikTokResponseError as e:
            logger.error(
                "Failed to re-authorize account with TikTok; error %e; description %e",
                e.error,
                e.error_description,
            )
            raise ReauthorizationError from e
        except Exception as e:
            logger.exception("Unhandled exception reauthorizing a TikTok account")
            raise ReauthorizationError from e

        return self._build_authorization(auth_response)

    def _build_authorization(self, auth_response: TikTokAccessTokenResponseSuccess):
        authorization: _TikTokAuthorization = {
            "access_token": auth_response["access_token"],
            "access_token_expiry": auth_response["expires_in"],
            "refresh_token": auth_response["refresh_token"],
            "refresh_token_expiry": auth_response["refresh_expires_in"],
            "scope": set(auth_response["scope"].split(",")),
            "authorized": True,
            "expired": False,
        }

        return authorization


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/tiktok/interactive/accept-connection"


class TikTokConnectionsAccessor:
    def __init__(
        self,
        *,
        social_accounts_table_adapter: DynamoAdapter,
        tiktok_adapter: TikTokAdapter,
        authorizer: TikTokAuthorizer,
        account_connection_adapter: OauthAccountConnectionAdapter,
    ):
        self._accounts_table_adapter = social_accounts_table_adapter
        self._tiktok_adapter = tiktok_adapter
        self._authorizer = authorizer
        self._account_connection_adapter = account_connection_adapter

    def initiate_account_connection(self, principal: Principal):
        auth_id = self._account_connection_adapter.write_auth_id_for_principal(
            principal
        )
        return self._authorizer.create_authorization_link(auth_id)

    def build_authorization(self, response: Mapping[str, str]):
        authorization_data = self._authorizer.build_authorization_using_code(response)

        if (state := response.get("state")) is None:
            error_message = "bad_request"
            raise AuthorizationError(error_message)

        principal = self._get_principal_from_state_id(state)

        return principal, authorization_data

    def complete_connection(
        self,
        principal: Principal,
        authorization_data: _TikTokAuthorization,
        *,
        relink_only: bool = False,
    ):
        user_information = self._tiktok_adapter.get_user_info(
            authorization_data["access_token"],
            # {"avatar_url", "display_name", "is_verified", "profile_deep_link"},
            frozenset(
                [
                    "open_id",
                    "avatar_url",
                    "display_name",
                    "profile_deep_link",
                    "is_verified",
                ]
            ),
        )

        if not user_information:
            error_message = "internal"
            raise AuthorizationError(error_message)

        open_id = user_information["data"]["user"].get("open_id")

        if open_id is None:
            logger.critical(
                "Could not find the user's open_id field in the TikTok getUserInfo response; response %s",
                user_information,
            )
            error_message = "application_error"
            raise AuthorizationError(error_message)

        existing_settings = self._get_account_settings(principal, open_id)

        if not existing_settings and relink_only:
            error_message = "quota"
            raise AuthorizationError(error_message)

        self._write_user_info_to_accounts_table(
            principal,
            open_id,
            user_information["data"]["user"],
        )
        self._write_tokens_to_accounts_table(principal, authorization_data, open_id)

        if existing_settings is None:
            self._write_default_settings_to_accounts_table(principal, open_id)

        return open_id

    def get_connected_accounts(self, principal: SimplePrincipal):
        account_records = self._accounts_table_adapter.query(
            QueryArgsBuilder(partition_key=_make_partition_key(principal)).begins_with(
                _SORT_KEY_NAME, _ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX
            )
        )
        raw_accounts = cast(
            list[TikTokAccountInfoRecord], account_records.get("Items", [])
        )
        return [_make_user_facing_account_info(record) for record in raw_accounts]

    def delete_connection(self, principal: SimplePrincipal, open_id: str):
        try:
            access_token = self.get_access_token_for_account(principal, open_id)
        except AuthorizationExpiredError:
            pass
        else:
            # TODO: This might fail if a user already revoked in TikTok's privacy settings
            self._tiktok_adapter.revoke_authorization(access_token)

        self._accounts_table_adapter.delete(
            _make_partition_key(principal),
            _make_attributes_sort_key(open_id),
        )
        self._accounts_table_adapter.delete(
            _make_partition_key(principal), _make_tokens_sort_key(open_id)
        )
        self._accounts_table_adapter.delete(
            _make_partition_key(principal), _make_settings_sort_key(open_id)
        )

    def get_access_token_for_account(self, principal: SimplePrincipal, open_id: str):
        connection = self._get_account_connection(principal, open_id)

        if connection is None:
            raise AccountNotFoundError(open_id)

        if connection["expired"] or not connection["authorized"]:
            raise AuthorizationExpiredError(open_id)

        updated_authorization = self._authorizer.update_authorization_if_necessary(
            connection
        )

        if updated_authorization is not connection:
            self._write_tokens_to_accounts_table(
                principal, updated_authorization, connection["open_id"]
            )
            self._update_expiration_status_on_info_record(
                principal,
                open_id,
                expired=updated_authorization["expired"],
                authorized=updated_authorization["authorized"],
            )
            if (
                updated_authorization["expired"]
                or not updated_authorization["authorized"]
            ):
                raise AuthorizationExpiredError(open_id)
            authorization = updated_authorization
        else:
            authorization = connection

        return authorization["access_token"]

    def _get_principal_from_state_id(self, state: str):
        if not self._account_connection_adapter:
            error_message = "internal"
            raise AuthorizationError(error_message)

        principal = self._account_connection_adapter.get_principal_for_auth_id(state)
        if not principal:
            error_message = "expired"
            raise AuthorizationError(error_message)
        return principal

    def _get_info_for_account(self, principal: SimplePrincipal, open_id: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_attributes_sort_key(open_id)
        )
        return cast(TikTokAccountInfoRecord | None, connection)

    def _get_account_connection(self, principal: SimplePrincipal, open_id: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_tokens_sort_key(open_id)
        )
        return cast(_TikTokTokensRecord | None, connection)

    def _get_account_settings(self, principal: SimplePrincipal, open_id: str):
        connection = self._accounts_table_adapter.read(
            _make_partition_key(principal), _make_settings_sort_key(open_id)
        )
        return cast(_TikTokSettingsRecord | None, connection)

    def _write_user_info_to_accounts_table(
        self,
        principal: SimplePrincipal,
        open_id: str,
        user_info: TikTokUserInfo,
    ):
        user_record: TikTokAccountInfoRecord = {
            "service": "tiktok",
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_attributes_sort_key_string(open_id),
            "open_id": open_id,
            "display_name": user_info.get("display_name", ""),
            "avatar": user_info.get("avatar_url", ""),
            "url": user_info.get("profile_deep_link", ""),
            "verified": user_info.get("is_verified", False),
            "expired": False,
            "authorized": True,
        }
        self._accounts_table_adapter.write(user_record)

    def _update_expiration_status_on_info_record(
        self,
        principal: SimplePrincipal,
        open_id: str,
        *,
        expired: bool,
        authorized: bool,
    ):
        self._accounts_table_adapter.update(
            _make_partition_key(principal),
            _make_attributes_sort_key(open_id),
            {"expired": expired, "authorized": authorized},
        )

    def _write_tokens_to_accounts_table(
        self,
        principal: SimplePrincipal,
        authorization: _TikTokAuthorization,
        open_id: str,
    ):
        token_record: _TikTokTokensRecord = {
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_tokens_sort_key_string(open_id),
            "open_id": open_id,
            "access_token": authorization["access_token"],
            "access_token_expiry": authorization["access_token_expiry"],
            "refresh_token": authorization["refresh_token"],
            "refresh_token_expiry": authorization["refresh_token_expiry"],
            "scope": authorization["scope"],
            "authorized": authorization["authorized"],
            "expired": authorization["expired"],
            "service": "tiktok",
            "directive": "tiktok_expiry_warning",
        }

        self._accounts_table_adapter.write(token_record)

    def _write_default_settings_to_accounts_table(
        self, principal: SimplePrincipal, open_id: str
    ):
        settings_record: _TikTokSettingsRecord = {
            _PARTITION_KEY_NAME: _make_partition_key_string(principal),
            _SORT_KEY_NAME: _make_settings_sort_key_string(open_id),
        }
        self._accounts_table_adapter.write(settings_record)


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": _make_partition_key_string(principal)}


def _make_partition_key_string(principal: SimplePrincipal):
    return principal.entity_id


def _make_tokens_sort_key(open_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_tokens_sort_key_string(open_id)}


def _make_tokens_sort_key_string(open_id: str):
    return f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{open_id.lower()}"


def _make_attributes_sort_key(open_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_attributes_sort_key_string(open_id)}


def _make_attributes_sort_key_string(open_id: str):
    return f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{open_id.lower()}"


def _make_settings_sort_key(open_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_settings_sort_key_string(open_id)}


def _make_settings_sort_key_string(open_id: str):
    return f"{_ACCOUNT_SETTINGS_SORT_KEY_PREFIX}{open_id.lower()}"


def _make_user_facing_account_info(record: TikTokAccountInfoRecord):
    account_info: UserFacingTikTokAccountInfo = {
        "id": record["open_id"],
        "name": record["display_name"],
        "avatar": record["avatar"],
        "url": record["url"],
        "verified": record["verified"],
        "expired": record["expired"],
        "authorized": record["authorized"],
    }
    return account_info


class AuthorizationError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class AccountNotFoundError(Exception):
    def __init__(self, open_id: str, *args: Any, **kwargs: Any):
        super().__init__(
            f"Cannot find TikTok account with the open_id {open_id}", *args, **kwargs
        )
        self.open_id = open_id


class AuthorizationExpiredError(Exception):
    def __init__(self, open_id: str, *args: Any, **kwargs: Any):
        super().__init__(
            f"Authorization for RedGIFs account with id {open_id} is expired or deauthorized",
            *args,
            **kwargs,
        )


class ReauthorizationError(Exception):
    pass
