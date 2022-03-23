import base64
import logging
import requests
from time import time
from typing import Literal, Optional, TypedDict, Union, cast
import uuid

from shared.dynamo import DynamoAdapter
from shared.secret import get_secret
from shared.types import DynamoKey
from shared.util import get_iso_time_string


SCOPES = "submit identity"
SECONDS_IN_AN_HOUR = 3600
CLIENT_INFO = get_secret("RedditApplication")
REDDIT_AUTH_STATE_TABLE_NAME = "RedditAuthStateTable"
REDDIT_ACCESS_TOKEN_ENDPOINT = "https://www.reddit.com/api/v1/access_token"
REDDIT_REVOKE_TOKEN_ENDPOINT = "https://www.reddit.com/api/v1/revoke_token"

logger = logging.getLogger(__name__)


def generate_reddit_connection_url(domain_name: str, app_team_id: str, user_id: str):
    authorization_id = TemporaryAuthorizationAdapter().write_record(
        app_team_id, user_id
    )
    return f"https://www.reddit.com/api/v1/authorize?client_id={CLIENT_INFO['client_id']}&response_type=code&state={authorization_id}&redirect_uri={_make_redirect_url(domain_name)}&duration=permanent&scope={SCOPES}"


def _generate_temporary_auth_id():
    return str(uuid.uuid4())


def _make_redirect_url(domain_name: str):
    return f"https://api.{domain_name}/v1/reddit/interactive/accept-connection"


class AuthorizationSuccessResponse(TypedDict):
    state: str
    code: str


class AuthorizationErrorResponse(TypedDict):
    state: str
    error: Literal[
        "access_denied", "unsupported_response_type", "invalid_scope", "invalid_request"
    ]


AuthorizationResponse = Union[AuthorizationSuccessResponse, AuthorizationErrorResponse]


class AuthRecordUser(TypedDict):
    app_team_id: str
    user_id: str


class _TempAuthRecord(AuthRecordUser):
    auth_id: str
    ttl: int


class TemporaryAuthorizationAdapter:
    def __init__(self, table_name: str = REDDIT_AUTH_STATE_TABLE_NAME):
        self._adapter = DynamoAdapter(table_name)

    def write_record(self, app_team_id: str, user_id: str):
        auth_id = _generate_temporary_auth_id()
        record: _TempAuthRecord = {
            "auth_id": auth_id,
            "app_team_id": app_team_id,
            "user_id": user_id,
            "ttl": int(time()) + SECONDS_IN_AN_HOUR,
        }
        self._adapter.write(record)
        return auth_id

    def get_user_for_record(
        self, response: AuthorizationResponse
    ) -> Union[AuthRecordUser, None]:
        # casted_response = cast(AuthorizationResponse, response)

        record = cast(
            _TempAuthRecord,
            DynamoAdapter(REDDIT_AUTH_STATE_TABLE_NAME).read(
                {"name": "auth_id", "value": response["state"]}
            ),
        )

        if not record:
            return

        return {"app_team_id": record["app_team_id"], "user_id": record["user_id"]}


class AccessTokenPayload(TypedDict):
    access_token: str
    refresh_token: Optional[str]
    token_type: str
    expires_in: int
    scope: str


class AccountConnectionRecord(TypedDict):
    app_team_id: str
    sort_key: str
    account_name: str
    access_token: str
    access_token_expiry: int
    refresh_token: str
    date_added: str
    authorized_by: str
    scope: str
    avatar: str


class RedditAccountInfo(TypedDict):
    username: str
    avatar: str


# def process_authorization_response(domain_name: str, response: dict[str, str]):
#     casted_response = cast(AuthorizationResponse, response)

#     record = cast(
#         _TempAuthRecord,
#         DynamoAdapter(REDDIT_AUTH_STATE_TABLE_NAME).read(
#             {"name": "auth_id", "value": casted_response["state"]}
#         ),
#     )

#     if not record:
#         return

#     app_team_id = record["app_team_id"]
#     user_id = record["user_id"]

#     if code := casted_response.get("code"):
#         connection_accessor = RedditConnectionsAccessor()
#         response_data = _get_access_token(code, domain_name)
#         account_info = _get_reddit_account_info(response_data["access_token"])
#         connection_accessor.create_connection(
#             app_team_id, user_id, response_data, account_info
#         )
#     else:
#         casted_response = cast(AuthorizationErrorResponse, casted_response)
#         if casted_response["error"] == "access_denied":
#             pass
#         else:
#             raise RuntimeError(
#                 f"An unexpected error was returned from Reddit during the OAuth flow: {casted_response['error']} (reference state {casted_response['state']} in Dynamo table)"
#             )


def _get_reddit_account_info(auth_token: str):
    with requests.get(
        "https://oauth.reddit.com/api/v1/me",
        headers={
            "User-Agent": "web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
            "Authorization": f"bearer {auth_token}",
        },
    ) as response:
        return response.json()


def _make_registration_record(
    app_team_id: str,
    user_id: str,
    account_name: str,
    avatar: str,
    response_data: AccessTokenPayload,
) -> AccountConnectionRecord:
    if not response_data["refresh_token"]:
        raise RuntimeError("Did not retrieve refresh token from Reddit")
    return {
        "app_team_id": app_team_id,
        "sort_key": f"account_{account_name}",
        "account_name": account_name,
        "access_token": response_data["access_token"],
        "access_token_expiry": int(time()) + (3600 - 60),
        "refresh_token": response_data["refresh_token"],
        "date_added": get_iso_time_string(),
        "authorized_by": user_id,
        "scope": response_data["scope"],
        "avatar": avatar,
    }


def _get_access_token(access_code: str, domain_name: str) -> AccessTokenPayload:
    body = f"grant_type=authorization_code&code={access_code}&redirect_uri={_make_redirect_url(domain_name)}"
    with requests.post(
        REDDIT_ACCESS_TOKEN_ENDPOINT,
        body,
        headers={
            "User-Agent": "web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
            "Authorization": _get_encoded_http_auth_credentials(),
        },
    ) as token_response:
        return token_response.json()


def _revoke_token(token: str):
    body = f"token={token}"
    with requests.post(
        REDDIT_REVOKE_TOKEN_ENDPOINT,
        body,
        headers={
            "User-Agent": "web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
            "Authorization": _get_encoded_http_auth_credentials(),
        },
    ):
        return


def _update_access_token(refresh_token: str) -> AccessTokenPayload:
    body = f"grant_type=refresh_token&refresh_token={refresh_token}"
    with requests.post(
        REDDIT_ACCESS_TOKEN_ENDPOINT,
        body,
        headers={
            "User-Agent": "web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
            "Authorization": _get_encoded_http_auth_credentials(),
        },
    ) as token_response:
        return token_response.json()


def _get_encoded_http_auth_credentials():
    client_id = CLIENT_INFO["client_id"]
    client_secret = CLIENT_INFO["client_secret"]
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")
    return f"Basic {credentials}"


class RedditConnectionsAccessor:
    def __init__(self, domain_name: str):
        self._adapter = DynamoAdapter("RegisteredRedditAccounts")
        self._domain_name = domain_name

    def create_connection(
        self,
        app_team_id: str,
        user_id: str,
        authorization_response: AuthorizationResponse,
    ):
        if code := authorization_response.get("code"):
            access_token_payload = _get_access_token(code, self._domain_name)
            account_info = _get_reddit_account_info(
                access_token_payload["access_token"]
            )
        else:
            authorization_response = cast(
                AuthorizationErrorResponse, authorization_response
            )
            if authorization_response["error"] == "access_denied":
                # TODO: Treat this like an application error if not the user's problem
                raise PermissionError
            else:
                raise RuntimeError(
                    f"An unexpected error was returned from Reddit during the OAuth flow: {authorization_response['error']} (reference state {authorization_response['state']} in Dynamo table)"
                )

        username = account_info["name"]

        # This will revoke the existing access token, if one exists

        self.delete_connection(app_team_id, username)
        record = _make_registration_record(
            app_team_id,
            user_id,
            username,
            account_info["snoovatar_img"],
            access_token_payload,
        )
        self._adapter.write(record)

    def get_access_token(self, app_team_id: str, account_name: str):
        current_record = self._get_connection_record(app_team_id, account_name)

        if not current_record:
            raise RuntimeError(
                "Connection not found for user/team and account combination"
            )

        if int(time()) < current_record["access_token_expiry"]:
            return current_record["access_token"]

        payload = _update_access_token(current_record["refresh_token"])

        self._update_connection(app_team_id, account_name, payload)

        return payload["access_token"]

    def delete_connection(self, app_team_id: str, account_name: str):
        if not (record := self._get_connection_record(app_team_id, account_name)):
            return

        self._adapter.delete(**_make_keys(app_team_id, account_name))
        _revoke_token(record["refresh_token"])

    def get_accounts(self, app_team_id: str) -> list[RedditAccountInfo]:
        results = self._adapter.query_begins_with(
            {"name": "app_team_id", "value": app_team_id}, "sort_key", "account_"
        )
        account_rows = cast(list[AccountConnectionRecord], results.get("Items", []))
        return [
            {"username": row["account_name"], "avatar": row["avatar"]}
            for row in account_rows
        ]

    def _get_connection_record(self, app_team_id: str, account_name: str):
        return cast(
            Optional[AccountConnectionRecord],
            self._adapter.read(**_make_keys(app_team_id, account_name)),
        )

    def _update_connection(
        self, app_team_id: str, account_name: str, payload: AccessTokenPayload
    ):
        self._adapter.update(
            values_to_update={
                "access_token": payload["access_token"],
                "access_token_expiry": int(time()) + payload["expires_in"] - 60,
                "scope": payload["scope"],
            },
            **_make_keys(app_team_id, account_name),
        )

    def _get_all_connections(self, app_team_id: str):
        return self._adapter.query_all_begins_with(
            {"name": "app_team_id", "value": app_team_id}, "sort_key", "account_"
        )


def _make_keys(app_team_id: str, account_name: str):
    partition_key: DynamoKey = {"name": "app_team_id", "value": app_team_id}
    sort_key: DynamoKey = {"name": "sort_key", "value": f"account_{account_name}"}

    return {"partition_key": partition_key, "sort_key": sort_key}
