import contextlib
from dataclasses import dataclass
import logging
from time import time
from typing import Any, Final, Literal, ReadOnly, TypedDict, cast

from shared.date import get_iso_time_string, get_iso_time_string_from_epoch
from shared.dynamo import ConditionError, DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_expression import EqExpression
from shared.oauth import InitiateConnectionError, OauthAccountConnectionAdapter
from shared.principal import POSTDADDY_USER, Principal, ProxyPrincipal
from shared.reddit.client import (
    RedditClient,
    RedditIdentityResponse,
    RedditPermissionsError,
    RedditSecret,
    RedditServiceUnavaliableError,
)

_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX: Final = "account_reddit_"
_ACCOUNT_SETTINGS_SORT_KEY_PREFIX: Final = "settings_reddit_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX: Final = "tokens_reddit_"
_SERVICE_IDENTIFIER: Final = "PostDaddy"

_SCOPES: Final = "submit identity flair read edit privatemessages modposts mysubreddits"

logger: Final = logging.getLogger(__name__)


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/reddit/interactive/accept-connection"


class _AuthorizationSuccessResponse(TypedDict):
    state: ReadOnly[str]
    code: ReadOnly[str]


class _AuthorizationErrorResponse(TypedDict):
    state: ReadOnly[str]
    error: ReadOnly[
        Literal[
            "access_denied",
            "unsupported_response_type",
            "invalid_scope",
            "invalid_request",
        ]
    ]


RedditAuthorizationResponse = (
    _AuthorizationSuccessResponse | _AuthorizationErrorResponse
)


@dataclass(frozen=True)
class _RefreshToken:
    token: str
    account_name: str


@dataclass(frozen=True)
class AuthorizedRedditSession:
    access_token: str
    account_name: str
    expiry_time: int


class _AccessTokenPayload(TypedDict):
    access_token: ReadOnly[str]
    refresh_token: ReadOnly[str | None]
    token_type: ReadOnly[str]
    expires_in: ReadOnly[int]
    scope: ReadOnly[str]


class RawRedditAccountInfoRow(TypedDict):
    service: ReadOnly[Literal["reddit"]]
    id: ReadOnly[str]
    sk: ReadOnly[str]
    username: ReadOnly[str]
    date_added: ReadOnly[str]
    authorized_by: ReadOnly[str]
    avatar: ReadOnly[str]
    link_karma: ReadOnly[int]
    comment_karma: ReadOnly[int]
    date_account_created: ReadOnly[str]
    last_updated: ReadOnly[str]
    is_suspended: ReadOnly[bool]
    is_verified: ReadOnly[bool]
    linked: ReadOnly[bool]


class RedditAccountInfo(TypedDict):
    username: ReadOnly[str]
    avatar: ReadOnly[str]
    comment_karma: ReadOnly[int]
    link_karma: ReadOnly[int]
    is_verified: ReadOnly[bool]
    is_suspended: ReadOnly[bool]
    date_created: ReadOnly[str]
    # score: ReadOnly[str]
    last_updated: ReadOnly[str]
    linked: ReadOnly[bool]


class RedditAccountSettings(TypedDict):
    username: ReadOnly[str]
    redgifs_account: ReadOnly[str | None]


class _RawRedditAccountSettingsRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    account_name: ReadOnly[str]
    redgifs_account: ReadOnly[str | None]


class _RawRedditAccountTokenRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    account_name: ReadOnly[str]
    access_token: ReadOnly[str]
    access_token_expiry: ReadOnly[int]
    refresh_token: ReadOnly[str]
    scope: ReadOnly[set[str]]
    linked: ReadOnly[bool]


_AccountConnectionError = Literal["banned", "denied", "quota", "unknown"]


def _make_account_information_record(
    entity_id: str,
    user_id: str,
    account_name: str,
    account_info: RedditIdentityResponse,
) -> RawRedditAccountInfoRow:
    return {
        "service": "reddit",
        _PARTITION_KEY_NAME: entity_id,
        _SORT_KEY_NAME: f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{account_name.lower()}",
        "username": account_name,
        "date_added": get_iso_time_string(),
        "authorized_by": user_id,
        "avatar": account_info["snoovatar_img"],
        "link_karma": account_info["link_karma"],
        "comment_karma": account_info["comment_karma"],
        "date_account_created": get_iso_time_string_from_epoch(
            account_info["created_utc"]
        ),
        "last_updated": get_iso_time_string(),
        "is_suspended": account_info["is_suspended"],
        "is_verified": account_info["verified"],
        "linked": True,
    }


def _make_settings_record(
    entity_id: str, account_name: str
) -> _RawRedditAccountSettingsRow:
    return {
        _PARTITION_KEY_NAME: entity_id,
        _SORT_KEY_NAME: f"{_ACCOUNT_SETTINGS_SORT_KEY_PREFIX}{account_name.lower()}",
        "account_name": account_name,
        "redgifs_account": None,
    }


def _make_account_token_record(
    entity_id: str,
    sort_key: str,
    account_name: str,
    response_data: _AccessTokenPayload,
) -> _RawRedditAccountTokenRow:
    if not response_data["refresh_token"]:
        error_message = "Did not retrieve refresh token from Reddit"
        raise RuntimeError(error_message)
    return {
        _PARTITION_KEY_NAME: entity_id,
        _SORT_KEY_NAME: f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{sort_key.lower()}",
        "account_name": account_name,
        "access_token": response_data["access_token"],
        "access_token_expiry": int(time()) + (3600 - 60),
        "refresh_token": response_data["refresh_token"],
        "scope": set(response_data["scope"].split()),
        "linked": True,
    }


class ReadOnlyRedditConnectionsAccessor:
    def __init__(self, reddit_table_adapter: DynamoAdapter):
        self._adapter = reddit_table_adapter

    def get_refresh_token(self, entity_id: str, account_name: str):
        current_record = self._get_account_token_record(entity_id, account_name)

        if not current_record:
            raise NonExistentConnectionError(account_name)

        if not current_record["linked"]:
            return None

        return _RefreshToken(
            current_record["refresh_token"], current_record["account_name"]
        )

    def get_non_specific_refresh_token(self, entity_id: str):
        accounts = self._get_account_token_records(entity_id)
        if not accounts:
            return None
        return accounts[0]["refresh_token"]

    def get_accounts(self, entity_id: str) -> list[RedditAccountInfo]:
        account_rows = self._get_account_info_records(entity_id)
        return [_make_user_facing_reddit_account_info(row) for row in account_rows]

    def get_account_info(self, entity_id: str, account_name: str):
        result = self._adapter.read(
            **_make_info_keys(entity_id, account_name), consistent=False
        )
        if not result:
            raise NonExistentConnectionError(account_name)
        return _make_user_facing_reddit_account_info(
            cast(RawRedditAccountInfoRow, result)
        )

    def get_service_account_name(self, account_identifier: str):
        account_row = self._get_account_token_record(
            _SERVICE_IDENTIFIER, account_identifier
        )

        if not account_row:
            return None

        return account_row["account_name"]

    def get_account_settings(
        self, entity_id: str, account_name: str
    ) -> RedditAccountSettings:
        settings = self._get_account_settings_record(entity_id, account_name)
        if settings is None:
            raise NonExistentConnectionError(account_name)
        return {
            "username": settings["account_name"],
            "redgifs_account": settings["redgifs_account"],
        }

    def get_number_of_connected_accounts(self, entity_id: str):
        account_tokens = self._get_account_token_records(entity_id)
        return len(account_tokens)

    def _get_account_info_record(self, entity_id: str, account_name: str):
        return cast(
            RawRedditAccountInfoRow | None,
            self._adapter.read(
                **_make_info_keys(entity_id, account_name.lower()), consistent=False
            ),
        )

    def _get_account_token_record(self, entity_id: str, account_name: str):
        return cast(
            _RawRedditAccountTokenRow | None,
            self._adapter.read(
                **_make_token_keys(entity_id, account_name.lower()), consistent=False
            ),
        )

    def _get_account_settings_record(self, entity_id: str, account_name: str):
        settings = self._adapter.read(
            **_make_settings_keys(entity_id, account_name), consistent=False
        )
        return cast(_RawRedditAccountSettingsRow | None, settings)

    def _get_account_info_records(self, entity_id: str):
        results = self._adapter.query(
            QueryArgsBuilder(
                partition_key={"name": _PARTITION_KEY_NAME, "value": entity_id}
            ).begins_with(_SORT_KEY_NAME, _ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX)
        )
        return cast(list[RawRedditAccountInfoRow], results.get("Items", []))

    def _get_account_token_records(self, entity_id: str):
        results = self._adapter.query(
            QueryArgsBuilder(
                partition_key={"name": _PARTITION_KEY_NAME, "value": entity_id}
            ).begins_with(_SORT_KEY_NAME, _ACCOUNT_TOKENS_SORT_KEY_PREFIX)
        )
        return cast(list[_RawRedditAccountTokenRow], results.get("Items", []))


class RedditConnectionsAccessor(ReadOnlyRedditConnectionsAccessor):
    def __init__(
        self,
        *,
        reddit_table_adapter: DynamoAdapter,
        base_api_endpoint: str,
        reddit_secret: RedditSecret,
        reddit_client: RedditClient,
        account_connection_adapter: OauthAccountConnectionAdapter | None = None,
    ):
        super().__init__(reddit_table_adapter)
        self._base_api_endpoint = base_api_endpoint
        self._account_connection_adapter = account_connection_adapter
        self._reddit_secret = reddit_secret
        self._reddit_client = reddit_client

    def initiate_account_connection(self, principal: Principal):
        """
        :raises InitiateConnectionError: if the instance is not authorized to initiate a new account connection
        """
        if not self._account_connection_adapter:
            raise InitiateConnectionError
        authorization_id = self._account_connection_adapter.write_auth_id_for_principal(
            principal
        )
        return f"https://www.reddit.com/api/v1/authorize?client_id={self._reddit_secret['client_id']}&response_type=code&state={authorization_id}&redirect_uri={_make_redirect_url(self._base_api_endpoint)}&duration=permanent&scope={_SCOPES}"

    def initiate_service_connection(self, account_identifier: str):
        """
        :raises InitiateConnectionError: if the instance is not authorized to initiate a new account connection
        """
        if not self._account_connection_adapter:
            raise InitiateConnectionError
        authorization_id = self._account_connection_adapter.write_auth_id_for_principal(
            ProxyPrincipal(_SERVICE_IDENTIFIER, account_identifier, POSTDADDY_USER)
        )
        return f"https://www.reddit.com/api/v1/authorize?client_id={self._reddit_secret['client_id']}&response_type=code&state={authorization_id}&redirect_uri={_make_redirect_url(self._base_api_endpoint)}&duration=permanent&scope={_SCOPES}"

    def create_connection(
        self,
        entity_id: str,
        user_id: str,
        authorization_response: RedditAuthorizationResponse,
        *,
        blacklist: frozenset[str],
        relink_only: bool = False,
    ):
        access_token_payload = self._get_token_payload(authorization_response)

        account_info = self._reddit_client.get_reddit_account_info(
            access_token_payload["access_token"]
        )

        if account_info is None:
            error_message = "unknown"
            raise CreateRedditConnectionError(error_message)

        display_username = account_info["name"]

        existing_settings = self._get_account_settings_record(
            entity_id, display_username
        )
        if relink_only and not existing_settings:
            if access_token_payload["refresh_token"]:
                self._reddit_client.revoke_refresh_token(
                    access_token_payload["refresh_token"]
                )
            error_message = "quota"
            raise CreateRedditConnectionError(error_message)

        # This will revoke the existing access token, if one exists
        self.delete_connection(entity_id, display_username)

        if display_username.lower() in blacklist:
            error_message = "banned"
            raise CreateRedditConnectionError(error_message)

        tokens = _make_account_token_record(
            entity_id,
            display_username,
            display_username,
            access_token_payload,
        )
        self._adapter.write(tokens)

        info = _make_account_information_record(
            entity_id,
            user_id,
            display_username,
            account_info,
        )
        self._adapter.write(info)

        if existing_settings:
            # This is rewritten since "delete_connection" deletes the settings row
            self._adapter.write(existing_settings)
        else:
            settings = _make_settings_record(entity_id, display_username)
            self._adapter.write(settings)

        return display_username

    def _get_token_payload(
        self,
        authorization_response: RedditAuthorizationResponse,
    ):
        if code := authorization_response.get("code"):
            try:
                return self._reddit_client.get_initial_tokens(
                    code, _make_redirect_url(self._base_api_endpoint)
                )
            except (RedditPermissionsError, RedditServiceUnavaliableError):
                error_message = "unknown"
                raise CreateRedditConnectionError(error_message)
        else:
            authorization_response = cast(
                _AuthorizationErrorResponse, authorization_response
            )
            if authorization_response["error"] == "access_denied":
                error_message = "denied"
                raise CreateRedditConnectionError(error_message)
            else:
                logger.error(
                    "An unexpected error was returned from Reddit during the OAuth flow: %s (reference state %s in Dynamo table); response: %s",
                    authorization_response["error"],
                    authorization_response["state"],
                    authorization_response,
                )
                error_message = "unknown"
                raise CreateRedditConnectionError(error_message)

    def create_service_connection(
        self,
        account_identifier: str,
        authorization_response: RedditAuthorizationResponse,
    ):
        access_token_payload = self._get_token_payload(authorization_response)

        # This will revoke the existing access token, if one exists
        self.delete_connection(_SERVICE_IDENTIFIER, account_identifier)

        account_info = self._reddit_client.get_reddit_account_info(
            access_token_payload["access_token"]
        )

        if account_info is None:
            error_message = "unknown"
            raise CreateRedditConnectionError(error_message)

        display_username = account_info["name"]

        tokens = _make_account_token_record(
            _SERVICE_IDENTIFIER,
            account_identifier,
            display_username,
            access_token_payload,
        )
        self._adapter.write(tokens)

        return tokens["account_name"]

    def get_authorized_session(self, entity_id: str, account_name: str):
        """
        :raises NonExistentConnectionError: if entity/account combination doesn't exist
        :raises RedditServiceUnavaliableError: if Reddit is down when retrieving an access token
        """
        current_record = self._get_account_token_record(entity_id, account_name)

        if not current_record:
            raise NonExistentConnectionError(account_name)

        if not current_record["linked"]:
            return None

        if int(time()) < current_record["access_token_expiry"]:
            return AuthorizedRedditSession(
                current_record["access_token"],
                current_record["account_name"],
                current_record["access_token_expiry"],
            )

        try:
            payload = self._reddit_client.get_new_tokens(
                current_record["refresh_token"]
            )
        except RedditPermissionsError:
            with contextlib.suppress(AlreadyDeauthorizedError):
                self.mark_account_as_deauthorized(entity_id, account_name)
            return None

        new_expiry_time = self._update_connection(entity_id, account_name, payload)

        return AuthorizedRedditSession(
            payload["access_token"], current_record["account_name"], new_expiry_time
        )

    def get_non_specific_authorized_session(self, entity_id: str):
        """
        :raises RedditServiceUnavaliableError: if Reddit is down when retrieving an access token
        """
        accounts = self._get_account_token_records(entity_id)
        for account in accounts:
            try:
                session = self.get_authorized_session(
                    entity_id, account["account_name"]
                )
            except NonExistentConnectionError:
                session = None
            if session:
                return session
        return None

    def delete_connection(self, entity_id: str, account_name: str):
        if tokens := self._get_account_token_record(entity_id, account_name):
            self._adapter.delete(**_make_token_keys(entity_id, account_name))
            self._reddit_client.revoke_refresh_token(tokens["refresh_token"])
        self._adapter.delete(**_make_info_keys(entity_id, account_name))
        self._adapter.delete(**_make_settings_keys(entity_id, account_name))

    def delete_service_connection(self, account_identifier: str):
        if tokens := self._get_account_token_record(
            _SERVICE_IDENTIFIER, account_identifier
        ):
            self._adapter.delete(
                **_make_token_keys(_SERVICE_IDENTIFIER, account_identifier)
            )
            self._reddit_client.revoke_refresh_token(tokens["refresh_token"])

    def _update_connection(
        self, entity_id: str, account_name: str, payload: _AccessTokenPayload
    ):
        new_expiry_time = int(time()) + payload["expires_in"] - 60
        self._adapter.update(
            values_to_update={
                "access_token": payload["access_token"],
                "access_token_expiry": new_expiry_time,
                "scope": set(payload["scope"].split()),
            },
            merge_maps=False,
            **_make_token_keys(entity_id, account_name.lower()),
            strict_update=False,
        )
        return new_expiry_time

    def mark_account_as_deauthorized(
        self,
        entity_id: str,
        account_name: str,
    ):
        # TODO: Use a strict conditional update as a deduplication mechanism to prevent race conditions
        # for dependent tasks (eg: sending an account deauthorized email).
        condition_error_hit = False
        try:
            self._adapter.update_if(
                values_to_update={"linked": False},
                merge_maps=False,
                **_make_token_keys(entity_id, account_name.lower()),
                strict_update=False,
                condition=EqExpression("linked", test=True),
            )
        except ConditionError:
            condition_error_hit = True

        try:
            self._adapter.update_if(
                values_to_update={"linked": False},
                merge_maps=False,
                **_make_info_keys(entity_id, account_name.lower()),
                strict_update=False,
                condition=EqExpression("linked", test=True),
            )
        except ConditionError:
            condition_error_hit = True

        if condition_error_hit:
            raise AlreadyDeauthorizedError

    def set_linked_redgifs_account(
        self, entity_id: str, reddit_username: str, redgifs_username: str
    ):
        self._adapter.update(
            **_make_settings_keys(entity_id, reddit_username),
            merge_maps=False,
            strict_update=False,
            values_to_update={
                "redgifs_account": redgifs_username,
            },
        )

    def clear_linked_redgifs_account(self, entity_id: str, reddit_username: str):
        self._adapter.update(
            **_make_settings_keys(entity_id, reddit_username),
            merge_maps=False,
            strict_update=False,
            values_to_update={"redgifs_account": None},
        )


def _make_info_keys(entity_id: str, account_name: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": _PARTITION_KEY_NAME, "value": entity_id},
        "sort_key": {
            "name": _SORT_KEY_NAME,
            "value": f"{_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX}{account_name.lower()}",
        },
    }


def _make_token_keys(entity_id: str, account_name: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": _PARTITION_KEY_NAME, "value": entity_id},
        "sort_key": {
            "name": _SORT_KEY_NAME,
            "value": f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{account_name.lower()}",
        },
    }


def _make_settings_keys(entity_id: str, account_name: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": _PARTITION_KEY_NAME, "value": entity_id},
        "sort_key": {
            "name": _SORT_KEY_NAME,
            "value": f"{_ACCOUNT_SETTINGS_SORT_KEY_PREFIX}{account_name.lower()}",
        },
    }


def has_service_tokens_for(
    social_accounts_table_adapter: DynamoAdapter, account_identifier: str
):
    token_row = cast(
        _RawRedditAccountTokenRow | None,
        social_accounts_table_adapter.read(
            **_make_token_keys(_SERVICE_IDENTIFIER, account_identifier),
            consistent=False,
        ),
    )
    return token_row is not None


# TODO (PD-3): Implement Redditor score for likelihood of being banned/suspended/etc.
# def _compute_posting_score(row: RawRedditAccountInfoRow):
#     return "green"


def _make_user_facing_reddit_account_info(
    row: RawRedditAccountInfoRow,
) -> RedditAccountInfo:
    return {
        "username": row["username"],
        "avatar": row["avatar"],
        "link_karma": row["link_karma"],
        "comment_karma": row["comment_karma"],
        "is_verified": row["is_verified"],
        "is_suspended": row["is_suspended"],
        "date_created": row["date_account_created"],
        "last_updated": row["last_updated"],
        "linked": row["linked"],
    }


class CreateRedditConnectionError(Exception):
    def __init__(self, reason: _AccountConnectionError, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class NonExistentConnectionError(Exception):
    def __init__(self, account_name: str, *args: Any, **kwargs: Any):
        super().__init__(
            *args,
            **kwargs,
        )
        self.message = f"Reddit account {account_name} not found"
        self.account_name = account_name


class _TempToken(TypedDict):
    token: ReadOnly[str | None]
    expiry: ReadOnly[int | None]


class TokenGetter:
    def __init__(self, reddit_accessor: RedditConnectionsAccessor):
        self._reddit_accessor = reddit_accessor
        self._stored_tokens: dict[str, _TempToken] = {}

    def get_latest_token(self, account_identifier: str):
        try:
            last_access_token = self._stored_tokens[account_identifier]
        except KeyError:
            last_access_token: _TempToken = {"token": None, "expiry": None}

        token_valid = (
            last_access_token["expiry"] is not None
            and int(time()) < last_access_token["expiry"]
        )
        if last_access_token["token"] is None or not token_valid:
            try:
                session = self._reddit_accessor.get_authorized_session(
                    "PostDaddy", account_identifier
                )
            except (NonExistentConnectionError, RedditServiceUnavaliableError):
                return None
            if session is None:
                return None
            last_access_token = {
                "token": session.access_token,
                "expiry": session.expiry_time,
            }

        self._stored_tokens[account_identifier] = last_access_token

        return last_access_token["token"]


class AlreadyDeauthorizedError(Exception):
    pass
