from collections.abc import Mapping
from decimal import Decimal
import logging
from typing import Any, Literal, TypedDict

from shared.dynamo import DynamoAdapter
from shared.oauth import OauthAccountConnectionAdapter
from shared.principal import Principal
from shared.tc import trycast
from shared.thirdparty.tiktok.api import (
    TikTokAdapter,
    TikTokAuthorizationResponseError,
    TikTokSecret,
)

# https://developers.tiktok.com/doc/login-kit-web/
# https://developers.tiktok.com/doc/oauth-user-access-token-management/


logger = logging.getLogger(__name__)


class _TikTokAuthorizationResponseSuccess(TypedDict):
    code: str
    scopes: str
    state: str


class _TikTokAuthorizationResponseFailure(TypedDict):
    error: str
    error_description: str


_TikTokAuthorizationResponse = (
    _TikTokAuthorizationResponseSuccess | _TikTokAuthorizationResponseFailure
)


class _TikTokTokensRecord(TypedDict):
    id: str
    sk: str  # Should be in format f"tokens_{service}_{username}
    username: str
    service: str
    access_token: str
    access_token_expiry: int | Decimal
    refresh_token: str
    refresh_token_expiry: int | Decimal
    scope: set[str]
    expired: bool
    authorized: bool
    directive: Literal[
        "tiktok_expiry_warning"
    ]  # TODO: Send an email when refresh_token is 1 month from expiration


class _TikTokSettingsRecord(TypedDict):
    id: str
    sk: str


class TikTokAccountInfoRecord(TypedDict):
    service: Literal["tiktok"]
    id: str
    sk: str
    username: str
    avatar: str
    url: str
    ## DUNNO if I need all these
    verified: bool
    expired: bool
    authorized: bool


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
        auth_response = trycast(_TikTokAuthorizationResponse | None, response)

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
            self._tiktok_adapter.get_authorization_data_using_code(
                auth_response["code"], expected_redirect_uri
            )
        except TikTokAuthorizationResponseError as e:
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


def _make_redirect_url(base_api_endpoint: str):
    return f"{base_api_endpoint}/tiktok/interactive/accept-connection"


class TikTokConnectionsAccessor:
    def __init__(
        self,
        *,
        social_accounts_table_adapter: DynamoAdapter,
        authorizer: TikTokAuthorizer,
        account_connection_adapter: OauthAccountConnectionAdapter,
    ):
        self._accounts_table_adapter = social_accounts_table_adapter
        self._authorizer = authorizer
        self._account_connection_adapter = account_connection_adapter

    def initiate_account_connection(self, principal: Principal):
        auth_id = self._account_connection_adapter.write_auth_id_for_principal(
            principal
        )
        return self._authorizer.create_authorization_link(auth_id)


class AuthorizationError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
