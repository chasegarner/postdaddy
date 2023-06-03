import base64
import contextlib
from dataclasses import dataclass
import logging
from time import time
from typing import Any, Literal, TypedDict, cast
from urllib.parse import quote_plus

import requests

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.oauth import InitiateConnectionError, OauthAccountConnectionAdapter
from shared.principal import Principal
from shared.reddit import MAIN_APP_USER_AGENT, reddit_request
from shared.util import get_iso_time_string, get_iso_time_string_from_epoch

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_ACCOUNT_ATTRIBUTES_SORT_KEY_PREFIX = "account_reddit_"
_ACCOUNT_SETTINGS_SORT_KEY_PREFIX = "settings_reddit_"
_ACCOUNT_TOKENS_SORT_KEY_PREFIX = "tokens_reddit_"

_SCOPES = "submit identity flair read edit privatemessages mysubreddits"
_REDDIT_ACCESS_TOKEN_ENDPOINT = "https://www.reddit.com/api/v1/access_token"
_REDDIT_REVOKE_TOKEN_ENDPOINT = "https://www.reddit.com/api/v1/revoke_token"

logger = logging.getLogger(__name__)


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/reddit/interactive/accept-connection"


class _AuthorizationSuccessResponse(TypedDict):
    state: str
    code: str


class _AuthorizationErrorResponse(TypedDict):
    state: str
    error: Literal[
        "access_denied", "unsupported_response_type", "invalid_scope", "invalid_request"
    ]


RedditAuthorizationResponse = (
    _AuthorizationSuccessResponse | _AuthorizationErrorResponse
)


class _RedditIdentityResponse(TypedDict):
    snoovatar_img: str
    created_utc: float
    comment_karma: int
    link_karma: int
    is_suspended: bool
    verified: bool
    name: str


@dataclass
class _RefreshToken:
    token: str
    account_name: str


@dataclass
class AuthorizedRedditSession:
    session: requests.Session
    account_name: str


class _AccessTokenPayload(TypedDict):
    access_token: str
    refresh_token: str | None
    token_type: str
    expires_in: int
    scope: str


class RawRedditAccountInfoRow(TypedDict):
    service: Literal["reddit"]
    id: str
    sk: str
    username: str
    date_added: str
    authorized_by: str
    avatar: str
    link_karma: int
    comment_karma: int
    date_account_created: str
    last_updated: str
    is_suspended: bool
    is_verified: bool
    linked: bool


class RedditAccountInfo(TypedDict):
    username: str
    avatar: str
    comment_karma: int
    link_karma: int
    is_verified: bool
    is_suspended: bool
    date_created: str
    # score: str
    last_updated: str
    linked: bool


class RedditAccountSettings(TypedDict):
    username: str
    redgifs_account: str | None


class _RawRedditAccountSettingsRow(TypedDict):
    id: str
    sk: str
    account_name: str
    redgifs_account: str | None


class _RawRedditAccountTokenRow(TypedDict):
    id: str
    sk: str
    account_name: str
    access_token: str
    access_token_expiry: int
    refresh_token: str
    scope: set[str]
    linked: bool


class RedditSecret(TypedDict):
    client_id: str
    client_secret: str


class ScriptAppRedditSecret(RedditSecret):
    username: str
    password: str


_AccountConnectionError = Literal["banned", "denied", "quota", "unknown"]


@reddit_request("/api/v1/me")
def _get_reddit_account_info(auth_token: str) -> _RedditIdentityResponse | None:
    try:
        with requests.get(
            "https://oauth.reddit.com/api/v1/me",
            headers={
                "User-Agent": MAIN_APP_USER_AGENT,
                "Authorization": f"bearer {auth_token}",
            },
            timeout=5,
        ) as response:
            if response.status_code >= 400:
                logger.error(
                    "Received a %s code from the /v1/me endpoint, response %s",
                    response.status_code,
                    response.text,
                )
                return None
            try:
                return response.json()
            except requests.JSONDecodeError:
                logger.error(
                    "Response from the /v1/me endpoint is not valid JSON, code %s, response %s",
                    response.status_code,
                    response.text,
                )
                return None
    except requests.Timeout:
        logger.error("Request to the /v1/me endpoint timed out")
        return None


def _make_account_information_record(
    entity_id: str,
    user_id: str,
    account_name: str,
    account_info: _RedditIdentityResponse,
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
    account_name: str,
    response_data: _AccessTokenPayload,
) -> _RawRedditAccountTokenRow:
    if not response_data["refresh_token"]:
        raise RuntimeError("Did not retrieve refresh token from Reddit")
    return {
        _PARTITION_KEY_NAME: entity_id,
        _SORT_KEY_NAME: f"{_ACCOUNT_TOKENS_SORT_KEY_PREFIX}{account_name.lower()}",
        "account_name": account_name,
        "access_token": response_data["access_token"],
        "access_token_expiry": int(time()) + (3600 - 60),
        "refresh_token": response_data["refresh_token"],
        "scope": set(response_data["scope"].split()),
        "linked": True,
    }


def _get_initial_tokens(
    access_code: str, domain_name: str, reddit_secret: RedditSecret
) -> _AccessTokenPayload | None:
    body = f"grant_type=authorization_code&code={access_code}&redirect_uri={_make_redirect_url(domain_name)}"
    try:
        with requests.post(
            _REDDIT_ACCESS_TOKEN_ENDPOINT,
            body,
            headers={
                "User-Agent": MAIN_APP_USER_AGENT,
                "Authorization": _get_encoded_http_auth_credentials(reddit_secret),
            },
            timeout=5,
        ) as response:
            if response.status_code >= 400:
                logger.error(
                    "Received a %s code from the %s endpoint, response %s",
                    response.status_code,
                    _REDDIT_ACCESS_TOKEN_ENDPOINT,
                    response.text,
                )
                return None
            try:
                return response.json()
            except requests.JSONDecodeError:
                logger.error(
                    "Response from the %s endpoint is not valid JSON, code %s, response %s",
                    _REDDIT_ACCESS_TOKEN_ENDPOINT,
                    response.status_code,
                    response.text,
                )
                return None
    except requests.Timeout:
        logger.error(
            "Request to the %s endpoint timed out", _REDDIT_ACCESS_TOKEN_ENDPOINT
        )
        return None


def _revoke_token(token: str, reddit_secret: RedditSecret):
    body = f"token={token}"
    with contextlib.suppress(requests.Timeout):
        with requests.post(
            _REDDIT_REVOKE_TOKEN_ENDPOINT,
            body,
            headers={
                "User-Agent": MAIN_APP_USER_AGENT,
                "Authorization": _get_encoded_http_auth_credentials(reddit_secret),
            },
            timeout=5,
        ) as response:
            if response.status_code >= 400:
                logger.error("Revoking a token failed, skipping")


def _get_new_access_token(
    refresh_token: str, reddit_secret: RedditSecret, user_agent: str | None = None
) -> _AccessTokenPayload:
    if not user_agent:
        user_agent = MAIN_APP_USER_AGENT
    body = f"grant_type=refresh_token&refresh_token={refresh_token}"
    try:
        with requests.post(
            _REDDIT_ACCESS_TOKEN_ENDPOINT,
            body,
            headers={
                "User-Agent": user_agent,
                "Authorization": _get_encoded_http_auth_credentials(reddit_secret),
            },
            timeout=5,
        ) as token_response:
            response = token_response
    except requests.Timeout:
        logger.error(
            "Could not retrieve a new access token for user (endpoint %s)",
            _REDDIT_ACCESS_TOKEN_ENDPOINT,
        )
        raise RedditServiceUnavaliableError("Failed to connect to Reddit")

    if response.status_code >= 500:
        logger.error(
            "Could not retrieve a new access token for user, Reddit is probably down; code: %s, response: %s",
            response.status_code,
            response.text,
        )
        raise RedditServiceUnavaliableError(
            "Reddit account authentication failed. Reddit is probably down."
        )

    if response.status_code >= 400:
        logger.error(
            "Could not retrieve a new access token for user, client error; code %s, response %s",
            response.status_code,
            response.text,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")

    try:
        response_data = response.json()
    except requests.JSONDecodeError:
        logger.error(
            "Could not deserialize a Reddit access token response, response: %s",
            response.text,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")

    if "error" in response_data:
        logger.error(
            "Error in Reddit access token response data, response JSON: %s",
            response_data,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")
    return response_data


def get_new_access_token_with_password(
    reddit_secret: ScriptAppRedditSecret, user_agent: str | None = None
) -> _AccessTokenPayload:
    """
    :raises RedditPermissionsError: if there is a client error or unexpected response getting the access token
    :raises RedditServiceUnavaliableError: if Reddit is down
    """
    encoded_username = quote_plus(reddit_secret["username"])
    encoded_password = quote_plus(reddit_secret["password"])
    if not user_agent:
        user_agent = MAIN_APP_USER_AGENT
    body = (
        f"grant_type=password&username={encoded_username}&password={encoded_password}"
    )
    try:
        with requests.post(
            _REDDIT_ACCESS_TOKEN_ENDPOINT,
            body,
            headers={
                "User-Agent": user_agent,
                "Authorization": _get_encoded_http_auth_credentials(reddit_secret),
            },
            timeout=5,
        ) as token_response:
            response = token_response
    except requests.Timeout:
        logger.error(
            "Could not retrieve a new access token for user %s (endpoint %s)",
            reddit_secret["username"],
            _REDDIT_ACCESS_TOKEN_ENDPOINT,
        )
        raise RedditServiceUnavaliableError("Failed to connect to Reddit")

    if response.status_code >= 500:
        logger.error(
            "Could not retrieve a new access token for user %s, Reddit is probably down; code: %s, response: %s",
            reddit_secret["username"],
            response.status_code,
            response.text,
        )
        raise RedditServiceUnavaliableError(
            "Reddit account authentication failed. Reddit is probably down."
        )

    if response.status_code >= 400:
        logger.error(
            "Could not retrieve a new access token for user %s, client error; code %s, response %s",
            reddit_secret["username"],
            response.status_code,
            response.text,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")

    try:
        response_data = response.json()
    except requests.JSONDecodeError:
        logger.error(
            "Could not deserialize a Reddit access token response for user %s, response: %s",
            reddit_secret["username"],
            response.text,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")

    if "error" in response_data:
        logger.error(
            "Error in Reddit access token response data for user %s, response JSON: %s",
            reddit_secret["username"],
            response_data,
        )
        raise RedditPermissionsError("Error authenticating with Reddit")

    return response_data


def _get_encoded_http_auth_credentials(reddit_secret: RedditSecret):
    client_id = reddit_secret["client_id"]
    client_secret = reddit_secret["client_secret"]
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")
    return f"Basic {credentials}"


class RedditConnectionsAccessor:
    def __init__(
        self,
        *,
        reddit_table_adapter: DynamoAdapter,
        base_api_endpoint: str,
        reddit_secret: RedditSecret,
        account_connection_adapter: OauthAccountConnectionAdapter | None = None,
    ):
        self._adapter = reddit_table_adapter
        self._base_api_endpoint = base_api_endpoint
        self._account_connection_adapter = account_connection_adapter
        self._reddit_secret = reddit_secret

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

    def create_connection(
        self,
        entity_id: str,
        user_id: str,
        authorization_response: RedditAuthorizationResponse,
        *,
        blacklist: set[str],
        relink_only: bool = False,
    ):
        if code := authorization_response.get("code"):
            access_token_payload = _get_initial_tokens(
                code, self._base_api_endpoint, self._reddit_secret
            )
        else:
            authorization_response = cast(
                _AuthorizationErrorResponse, authorization_response
            )
            if authorization_response["error"] == "access_denied":
                raise CreateRedditConnectionError("denied")
            else:
                logger.error(
                    "An unexpected error was returned from Reddit during the OAuth flow: %s (reference state %s in Dynamo table); response: %s",
                    authorization_response["error"],
                    authorization_response["state"],
                    authorization_response,
                )
                raise CreateRedditConnectionError("unknown")

        if access_token_payload is None:
            raise CreateRedditConnectionError("unknown")

        account_info = _get_reddit_account_info(access_token_payload["access_token"])

        if account_info is None:
            raise CreateRedditConnectionError("unknown")

        display_username = account_info["name"]

        existing_settings = self._get_account_settings_record(
            entity_id, display_username
        )
        if relink_only:
            if not existing_settings:
                if access_token_payload["refresh_token"]:
                    _revoke_token(
                        access_token_payload["refresh_token"], self._reddit_secret
                    )
                raise CreateRedditConnectionError("quota")

        # This will revoke the existing access token, if one exists
        self.delete_connection(entity_id, display_username)

        if display_username.lower() in blacklist:
            raise CreateRedditConnectionError("banned")

        tokens = _make_account_token_record(
            entity_id,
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

    def _get_access_token(self, entity_id: str, account_name: str):
        current_record = self._get_account_token_record(entity_id, account_name)

        if not current_record:
            raise NonExistentConnectionError(account_name)

        if not current_record["linked"]:
            return None, current_record["account_name"]

        if int(time()) < current_record["access_token_expiry"]:
            return current_record["access_token"], current_record["account_name"]

        try:
            payload = _get_new_access_token(
                current_record["refresh_token"], self._reddit_secret
            )
        except RedditPermissionsError:
            self._mark_as_unlinked(entity_id, account_name)
            return None, current_record["account_name"]

        self._update_connection(entity_id, account_name, payload)
        return payload["access_token"], current_record["account_name"]

    def get_authorized_session(self, entity_id: str, account_name: str):
        """
        :raises NonExistentConnectionError: if entity/account combination doesn't exist
        :raises RedditServiceUnavaliableError: if Reddit is down when retrieving an access token
        """
        access_token, display_account_name = self._get_access_token(
            entity_id, account_name
        )

        if access_token is None:
            return None

        session = requests.Session()
        session.headers.update(
            {
                "Authorization": f"bearer {access_token}",
                "User-Agent": MAIN_APP_USER_AGENT,
            }
        )
        return AuthorizedRedditSession(session, display_account_name)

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

    def get_refresh_token(self, entity_id: str, account_name: str):
        current_record = self._get_account_token_record(entity_id, account_name)

        if not current_record:
            return None

        return _RefreshToken(
            current_record["refresh_token"], current_record["account_name"]
        )

    def get_non_specific_refresh_token(self, entity_id: str):
        accounts = self._get_account_token_records(entity_id)
        if not accounts:
            return
        return accounts[0]["refresh_token"]

    def delete_connection(self, entity_id: str, account_name: str):
        if tokens := self._get_account_token_record(entity_id, account_name):
            self._adapter.delete(**_make_token_keys(entity_id, account_name))
            _revoke_token(tokens["refresh_token"], self._reddit_secret)
        self._adapter.delete(**_make_info_keys(entity_id, account_name))
        self._adapter.delete(**_make_settings_keys(entity_id, account_name))

    def get_accounts(self, entity_id: str) -> list[RedditAccountInfo]:
        account_rows = self._get_account_info_records(entity_id)
        return [_make_user_facing_reddit_account_info(row) for row in account_rows]

    def get_account_info(self, entity_id: str, account_name: str):
        result = self._adapter.read(**_make_info_keys(entity_id, account_name))
        if not result:
            raise NonExistentConnectionError(account_name)
        return _make_user_facing_reddit_account_info(
            cast(RawRedditAccountInfoRow, result)
        )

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

    def _get_account_info_record(self, entity_id: str, account_name: str):
        return cast(
            RawRedditAccountInfoRow | None,
            self._adapter.read(**_make_info_keys(entity_id, account_name.lower())),
        )

    def _get_account_token_record(self, entity_id: str, account_name: str):
        return cast(
            _RawRedditAccountTokenRow | None,
            self._adapter.read(**_make_token_keys(entity_id, account_name.lower())),
        )

    def _get_account_settings_record(self, entity_id: str, account_name: str):
        settings = self._adapter.read(**_make_settings_keys(entity_id, account_name))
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

    def _update_connection(
        self, entity_id: str, account_name: str, payload: _AccessTokenPayload
    ):
        self._adapter.update(
            values_to_update={
                "access_token": payload["access_token"],
                "access_token_expiry": int(time()) + payload["expires_in"] - 60,
                "scope": set(payload["scope"].split()),
            },
            **_make_token_keys(entity_id, account_name.lower()),
        )

    def _mark_as_unlinked(
        self,
        entity_id: str,
        account_name: str,
    ):
        self._adapter.update(
            values_to_update={"linked": False},
            **_make_token_keys(entity_id, account_name.lower()),
        )
        self._adapter.update(
            values_to_update={"linked": False},
            **_make_info_keys(entity_id, account_name.lower()),
        )

    def set_linked_redgifs_account(
        self, entity_id: str, reddit_username: str, redgifs_username: str
    ):
        self._adapter.update(
            **_make_settings_keys(entity_id, reddit_username),
            values_to_update={
                "redgifs_account": redgifs_username,
            },
        )

    def clear_linked_redgifs_account(self, entity_id: str, reddit_username: str):
        self._adapter.update(
            **_make_settings_keys(entity_id, reddit_username),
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


class RedditPermissionsError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason


class RedditServiceUnavaliableError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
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
