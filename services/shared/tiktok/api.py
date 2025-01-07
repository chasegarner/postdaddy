import logging
from typing import Any, Final, Literal, ReadOnly, TypedDict
from urllib.parse import unquote

import httpx

from shared.metrics import MetricConstants, MetricsGenerator
from shared.request import run_api_operation_with_metrics

logger: Final = logging.getLogger(__name__)


class TikTokSecret(TypedDict):
    key: ReadOnly[str]
    secret: ReadOnly[str]


class _TikTokEmptyErrorObject(TypedDict):
    error: ReadOnly[Literal["ok"]]
    error_description: ReadOnly[Literal[""]]
    log_id: ReadOnly[str]


class TikTokAccessTokenResponseSuccess(TypedDict):
    access_token: ReadOnly[str]
    expires_in: ReadOnly[int]
    open_id: ReadOnly[str]
    refresh_expires_in: ReadOnly[int]
    refresh_token: ReadOnly[str]
    scope: ReadOnly[str]
    token_type: ReadOnly[Literal["Bearer"]]


class _TikTokAccessTokenResponseFailure(TypedDict):
    error: ReadOnly[str]
    error_description: ReadOnly[str]
    log_id: ReadOnly[str]


_TikTokAccessTokenResponse = (
    TikTokAccessTokenResponseSuccess | _TikTokAccessTokenResponseFailure
)


class _TikTokErrorObject(TypedDict):
    code: ReadOnly[str]
    error_description: ReadOnly[str]
    log_id: ReadOnly[str]


class _TikTokErrorResponse(TypedDict):
    error: ReadOnly[_TikTokErrorObject]


class _TikTokRevokeAuthorizationSuccess(TypedDict):
    pass


class _TikTokRevokeAuthorizationFailure(TypedDict):
    error: ReadOnly[str]
    error_description: ReadOnly[str]
    log_id: ReadOnly[str]


_TikTokRevokeAuthorization = (
    _TikTokRevokeAuthorizationSuccess | _TikTokRevokeAuthorizationFailure
)


_UserInfoFields = Literal[
    # user.info.basic
    "open_id",
    "union_id",
    "avatar_url",
    "avatar_url_100",
    "avatar_large_url",
    "display_name",
    # user.info.profile
    "bio_description",
    "profile_deep_link",
    "is_verified",
    # user.info.stats
    "follower_count",
    "following_count",
    "likes_count",
    "video_count",
]


class TikTokUserInfo(TypedDict, total=False):
    open_id: ReadOnly[str]
    union_id: ReadOnly[str]
    avatar_url: ReadOnly[str]
    avatar_url_100: ReadOnly[str]
    avatar_large_url: ReadOnly[str]
    display_name: ReadOnly[str]

    bio_description: ReadOnly[str]
    profile_deep_link: ReadOnly[str]
    is_verified: ReadOnly[bool]

    follower_count: ReadOnly[int]
    following_count: ReadOnly[int]
    likes_count: ReadOnly[int]
    video_count: ReadOnly[int]


class _TikTokUserInfoData(TypedDict):
    user: ReadOnly[TikTokUserInfo]


class _TikTokGetUserInfoResponse(TypedDict):
    data: ReadOnly[_TikTokUserInfoData]
    error: ReadOnly[_TikTokErrorObject]


_TikTokPrivacyLevelOption = Literal[
    "PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"
]


class _TikTokCreatorInfo(TypedDict):
    creator_avatar_url: ReadOnly[str]
    creator_username: ReadOnly[str]
    creator_nickname: ReadOnly[str]
    privacy_level_options: ReadOnly[list[_TikTokPrivacyLevelOption]]
    comment_disabled: ReadOnly[bool]
    duet_disabled: ReadOnly[bool]
    stitch_disabled: ReadOnly[bool]
    max_video_post_duration: ReadOnly[int]


class _TikTokQueryCreatorInfoResponseSuccess(TypedDict):
    data: ReadOnly[_TikTokCreatorInfo]
    error: ReadOnly[_TikTokEmptyErrorObject]


_TikTokQueryCreatorInfoResponse = (
    _TikTokQueryCreatorInfoResponseSuccess | _TikTokErrorResponse
)


class TikTokAdapter:
    def __init__(self, *, secret: TikTokSecret, metrics_generator: MetricsGenerator):
        self._http_client = httpx.Client(timeout=5)
        self._secret = secret
        self._metrics_generator = metrics_generator

    def get_authorization_data_using_code(self, code: str, redirect_uri: str):
        request = httpx.Request(
            "POST",
            "https://open.tiktokapis.com/v2/oauth/token/",
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={
                "client_key": self._secret["key"],
                "client_secret": self._secret["secret"],
                "code": unquote(code),
                "grant_type": "authorization_code",
                "redirect_uri": redirect_uri,
            },
        )

        return self._get_authorization_data(request)

    def get_authorization_data_using_refresh_token(self, refresh_token: str):
        request = httpx.Request(
            "POST",
            "https://open.tiktokapis.com/v2/oauth/token/",
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={
                "client_key": self._secret["key"],
                "client_secret": self._secret["secret"],
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            },
        )

        return self._get_authorization_data(request)

    def _get_authorization_data(self, request: httpx.Request):
        response = self._make_api_call(
            request, friendly_name="GetAuthorizationToken", endpoint="/v2/oauth/token"
        )

        try:
            response_data: _TikTokAccessTokenResponse = response.json()
        except ValueError as e:
            raise JsonResponseError from e

        if "error" in response_data:
            raise TikTokResponseError(
                response_data["error"], response_data.get("error_description")
            )

        return response_data

    def revoke_authorization(self, access_token: str):
        request = httpx.Request(
            "POST",
            "https://open.tiktokapis.com/v2/oauth/revoke/",
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={
                "client_key": self._secret["key"],
                "client_secret": self._secret["secret"],
                "token": access_token,
            },
        )

        response = self._make_api_call(
            request, friendly_name="RevokeAuthorization", endpoint="/v2/oauth/revoke"
        )

        try:
            response_data: _TikTokRevokeAuthorization = response.json()
        except ValueError as e:
            raise JsonResponseError from e

        if "error" in response_data:
            raise TikTokResponseError(
                response_data["error"], response_data.get("error_description")
            )

        return response_data

    def get_user_info(self, access_token: str, fields: frozenset[_UserInfoFields]):
        request = httpx.Request(
            "GET",
            "https://open.tiktokapis.com/v2/user/info/",
            headers={"Authorization": f"Bearer {access_token}"},
            params={"fields": ",".join(list(fields))},
        )

        response = self._make_api_call(
            request, friendly_name="GetUserInfo", endpoint="/v2/user/info"
        )

        try:
            response_data: _TikTokGetUserInfoResponse = response.json()
        except ValueError as e:
            raise JsonResponseError from e

        if response_data["error"]["code"] != "ok":
            error_data = response_data["error"]
            logger.error(
                "Failed to get user info for TikTok account; error: %s", error_data
            )
            raise TikTokResponseError(
                error_data["code"], error_data["error_description"]
            )

        return response_data

    def query_creator_info(self, access_token: str):
        request = httpx.Request(
            "POST",
            "https://open.tiktokapis.com/v2/post/publish/creator_info/query/",
            headers={
                "Authorization": access_token,
                "Content-Type": "Content-Type: application/json; charset=UTF-8",
            },
        )

        response = self._make_api_call(
            request,
            friendly_name="QueryCreatorInfo",
            endpoint="/v2/post/publish/creator_info/query",
        )

        try:
            response_data: _TikTokQueryCreatorInfoResponse = response.json()
        except ValueError as e:
            raise JsonResponseError from e

        if "data" not in response_data:
            error_data = response_data["error"]
            logger.error("Failed to query TikTok creator info; error: %s", error_data)
            raise TikTokResponseError(
                error_data["code"], error_data["error_description"]
            )

        return response_data

    def _make_api_call(
        self, request: httpx.Request, *, friendly_name: str, endpoint: str
    ):
        return run_api_operation_with_metrics(
            http_client=self._http_client,
            metrics_generator=self._metrics_generator,
            request=request,
            dependency_name=MetricConstants.DEPENDENCY_TIKTOK,
            api_method_name=friendly_name,
            standardized_endpoint_name=endpoint,
        )


class JsonResponseError(Exception):
    pass


class TikTokResponseError(Exception):
    def __init__(
        self, error: str, error_description: str | None, *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.error = error
        self.error_description = error_description
