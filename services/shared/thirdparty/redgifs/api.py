import logging
from types import TracebackType
from typing import Callable, Literal, TypedDict, TypeVar, cast

import httpx

logger = logging.getLogger(__name__)


_ACCESS_TOKEN_ENDPOINT = "https://api.redgifs.com/v2/oauth/token"
_USER_INFORMATION_ENDPOINT = "https://api.redgifs.com/v1/me"


T = TypeVar("T")


class _RedgifsAccessTokenResponse(TypedDict):
    token_type: Literal["Bearer"]
    scope: str
    access_token: str
    expires_in: int
    refresh_token: str
    refresh_token_expires_in: int


class RedgifsUserInfoResponse(TypedDict):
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


class Redgifs:
    def __init__(self, token_getter: Callable[[], str]):
        self._client: httpx.Client
        self._token_getter = token_getter

    def __enter__(self):
        self._client = httpx.Client(timeout=5)
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ):
        self._client.close()

    def get_user_information(self):
        return _get_user_information(self._client, self._token_getter())


def get_tokens(form_data: dict[str, str]):
    with httpx.Client(timeout=5) as client:
        payload = _run_request(
            client,
            httpx.Request(
                "POST",
                _ACCESS_TOKEN_ENDPOINT,
                data=form_data,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            ),
            _RedgifsAccessTokenResponse,
        )

    return payload


def _get_user_information(client: httpx.Client, access_token: str):
    payload = _run_request(
        client,
        httpx.Request(
            "GET",
            _USER_INFORMATION_ENDPOINT,
            headers={
                "Authorization": f"Bearer {access_token}",
            },
        ),
        RedgifsUserInfoResponse,
    )

    return payload


def _run_request(
    client: httpx.Client, request: httpx.Request, return_type: type[T]
) -> T | None:
    try:
        response = client.send(request)
    except httpx.TimeoutException:
        logger.error("Request to %s timed out", request.url)
        return None

    if response.status_code >= 400:
        logger.error(
            "Received status code %s for request to %s: %s",
            response.status_code,
            request.url,
            response.text,
        )
        return None

    try:
        payload = response.json()
    except ValueError:
        logger.error(
            "Failed to decode JSON for request to %s: %s", request.url, response.text
        )
        return None

    return cast(return_type, payload)
