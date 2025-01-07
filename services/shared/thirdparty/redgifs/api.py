import asyncio
from dataclasses import dataclass
from http import HTTPStatus
import logging
from pathlib import Path
from types import TracebackType
from typing import Final, Literal, ReadOnly, TypedDict, TypeVar, cast

import httpx

logger: Final = logging.getLogger(__name__)


_ACCESS_TOKEN_ENDPOINT: Final = "https://api.redgifs.com/v2/oauth/token"  # noqa: S105
_DELETE_GIF_ENDPOINT_TEMPLATE: Final = "https://api.redgifs.com/v1/me/gifs/{}"
_DIRECT_IMAGE_LINK_TEMPLATE: Final = "https://i.redgifs.com/i/{}.jpg"
_GET_GIF_ENDPOINT_TEMPLATE: Final = "https://api.redgifs.com/v2/gifs/{}"
_GET_GIFS_ENCODE_STATUS_TEMPLATE: Final = (
    "https://api.redgifs.com/v1/gifs/fetch/status/{}"
)
_GET_UPLOAD_TOKEN_ENDPOINT: Final = "https://api.redgifs.com/v2/upload"  # noqa: S105
_GET_UPLOAD_STATUS_ENDPOINT_TEMPLATE: Final = (
    "https://api.redgifs.com/v2/upload/{}/status"
)
_GIF_PAGE_TEMPLATE: Final = "https://www.redgifs.com/watch/{}"
_SUBMIT_GIFS_ENDPOINT: Final = "https://api.redgifs.com/v2/gifs/submit"
_USER_INFORMATION_ENDPOINT: Final = "https://api.redgifs.com/v1/me"


_T = TypeVar("_T")


class _RedgifsAccessTokenResponse(TypedDict):
    token_type: ReadOnly[Literal["Bearer"]]
    scope: ReadOnly[str]
    access_token: ReadOnly[str]
    expires_in: ReadOnly[int]
    refresh_token: ReadOnly[str]
    refresh_token_expires_in: ReadOnly[int]


class RedgifsUserInfoResponse(TypedDict):
    creationtime: ReadOnly[int]
    description: ReadOnly[str | None]
    email: ReadOnly[str]
    followers: ReadOnly[int]
    following: ReadOnly[int]
    gifs: ReadOnly[int]
    name: ReadOnly[str]
    poster: ReadOnly[str | None]
    preferences: ReadOnly[list[str]]
    preview: ReadOnly[str | None]
    profileImageUrl: ReadOnly[str | None]
    profileUrl: ReadOnly[str]
    publishedCollections: ReadOnly[int]
    publishedGifs: ReadOnly[int]
    roles: ReadOnly[None]
    status: ReadOnly[str]
    subscription: ReadOnly[int]
    thumbnail: ReadOnly[str | None]
    totalGifs: ReadOnly[int]
    url: ReadOnly[str]
    username: ReadOnly[str]
    verified: ReadOnly[bool]
    views: ReadOnly[int]


class _RedgifsUploadTokenResponse(TypedDict):
    id: ReadOnly[str]
    status: ReadOnly[Literal["waiting", "ready"]]
    method: ReadOnly[Literal["PUT"]]
    url: ReadOnly[str]


class _RedgifsUploadFileResponse(TypedDict):
    pass


_UploadStatus = Literal["ready", "waiting", "error"]


class _RedgifsCheckUploadStatusResponse(TypedDict):
    id: ReadOnly[str]
    status: ReadOnly[_UploadStatus]


class _RedgifsSubmitGifsResponse(TypedDict):
    id: ReadOnly[str]
    duration: ReadOnly[int]  # in seconds


class _RedgifsFetchGifsEncodeStatusResponse(TypedDict):
    task: ReadOnly[Literal["encoding", "complete", "error"]]


class _RedgifsDeleteGifResponse(TypedDict):
    status: ReadOnly[Literal["ok"]]


@dataclass(frozen=True)
class RedgifsUploadResponse:
    id: str
    url: str


class Redgifs:
    def __init__(self):
        self._client: httpx.Client
        self._async_client: httpx.AsyncClient

    def __enter__(self):
        self._client = httpx.Client(timeout=5)
        return self

    async def __aenter__(self):
        self._async_client = httpx.AsyncClient(timeout=5)
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ):
        self._client.close()

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ):
        await self._async_client.aclose()

    def get_user_information(self, access_token: str):
        return _get_user_information(self._client, access_token)

    async def upload_image(self, access_token: str, file_path: Path):
        redgifs_id = await self._upload_media(access_token, file_path, keep_audio=False)
        if redgifs_id is None:
            return None
        return RedgifsUploadResponse(
            redgifs_id, _DIRECT_IMAGE_LINK_TEMPLATE.format(redgifs_id)
        )

    async def upload_video(
        self, access_token: str, file_path: Path, *, keep_audio: bool = False
    ):
        redgifs_id = await self._upload_media(
            access_token, file_path, keep_audio=keep_audio
        )
        if redgifs_id is None:
            return None
        return RedgifsUploadResponse(redgifs_id, _GIF_PAGE_TEMPLATE.format(redgifs_id))

    async def _upload_media(
        self, access_token: str, file_path: Path, *, keep_audio: bool
    ):
        token_response = await _get_file_upload_token(self._async_client, access_token)
        if token_response is None:
            return None
        video_upload_response = await _upload_file(
            self._async_client, token_response["url"], file_path
        )
        if video_upload_response is None:
            return None

        while True:
            upload_status_response = await _check_file_upload_status(
                self._async_client, access_token, token_response["id"]
            )

            if upload_status_response is None:
                return None

            upload_status = upload_status_response["status"]

            if upload_status not in {"ready", "error"}:
                await asyncio.sleep(1)
            else:
                break

        file_encoding_response = await _encode_uploaded_files(
            self._async_client,
            access_token,
            token_response["id"],
            keep_audio=keep_audio,
        )

        if file_encoding_response is None:
            return None

        await asyncio.sleep(file_encoding_response["duration"])

        while True:
            check_for_encoding_completion_status_response = (
                await _get_file_encoding_status(
                    self._async_client, access_token, file_encoding_response["id"]
                )
            )

            if check_for_encoding_completion_status_response is None:
                return None

            encode_status = check_for_encoding_completion_status_response["task"]

            if encode_status not in {"complete", "error"}:
                await asyncio.sleep(1)
            else:
                break

        return file_encoding_response["id"]

    def delete_media(self, access_token: str, redgifs_id: str):
        response = _delete_media(self._client, access_token, redgifs_id)
        return response is not None

    async def check_if_gif_deleted(self, access_token: str, redgifs_id: str):
        return await _check_if_gif_deleted(self._async_client, access_token, redgifs_id)


def get_tokens(form_data: dict[str, str]):
    with httpx.Client(timeout=5) as client:
        return _run_request(
            client,
            httpx.Request(
                "POST",
                _ACCESS_TOKEN_ENDPOINT,
                data=form_data,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            ),
            _RedgifsAccessTokenResponse,
        )


def _get_user_information(client: httpx.Client, access_token: str):
    return _run_request(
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


async def _get_file_upload_token(
    client: httpx.AsyncClient, access_token: str, md5_hash: str | None = None
):
    return await _run_async_request(
        client,
        httpx.Request(
            "POST",
            _GET_UPLOAD_TOKEN_ENDPOINT,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            json={} if md5_hash is None else {"md5": md5_hash},
        ),
        _RedgifsUploadTokenResponse,
    )


async def _upload_file(client: httpx.AsyncClient, upload_url: str, file_path: Path):
    with file_path.open(mode="rb") as media_file:
        return await _run_async_request(
            client,
            httpx.Request("PUT", upload_url, content=media_file.read()),
            _RedgifsUploadFileResponse,
        )


async def _check_file_upload_status(
    client: httpx.AsyncClient, access_token: str, ticket_id: str
):
    return await _run_async_request(
        client,
        httpx.Request(
            "GET",
            _GET_UPLOAD_STATUS_ENDPOINT_TEMPLATE.format(ticket_id),
            headers={
                "Authorization": f"Bearer {access_token}",
            },
        ),
        _RedgifsCheckUploadStatusResponse,
    )


async def _encode_uploaded_files(
    client: httpx.AsyncClient, access_token: str, ticket_id: str, *, keep_audio: bool
):
    return await _run_async_request(
        client,
        httpx.Request(
            "POST",
            _SUBMIT_GIFS_ENDPOINT,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            json={
                "ticket": ticket_id,
                "keepAudio": keep_audio,
                # TODO: May need "tags", "sexuality", and "private"
            },
        ),
        _RedgifsSubmitGifsResponse,
    )


async def _get_file_encoding_status(
    client: httpx.AsyncClient, access_token: str, encode_id: str
):
    return await _run_async_request(
        client,
        httpx.Request(
            "GET",
            _GET_GIFS_ENCODE_STATUS_TEMPLATE.format(encode_id),
            headers={
                "Authorization": f"Bearer {access_token}",
            },
        ),
        _RedgifsFetchGifsEncodeStatusResponse,
    )


def _delete_media(client: httpx.Client, access_token: str, redgifs_id: str):
    return _run_request(
        client,
        httpx.Request(
            "DELETE",
            _DELETE_GIF_ENDPOINT_TEMPLATE.format(redgifs_id),
            headers={
                "Authorization": f"Bearer {access_token}",
            },
        ),
        _RedgifsDeleteGifResponse,
    )


async def _check_if_gif_deleted(
    client: httpx.AsyncClient, access_token: str, redgifs_id: str
):
    request = httpx.Request(
        "GET",
        _GET_GIF_ENDPOINT_TEMPLATE.format(redgifs_id),
        headers={
            "Authorization": f"Bearer {access_token}",
        },
    )
    try:
        response = await client.send(request)
    except httpx.TimeoutException:
        logger.error("Request to %s timed out", request.url)
        return None

    return response.status_code == HTTPStatus.GONE


def _run_request(
    client: httpx.Client, request: httpx.Request, return_type: type[_T]
) -> _T | None:
    try:
        response = client.send(request)
    except httpx.TimeoutException:
        logger.error("Request to %s timed out", request.url)
        return None

    return _validate_and_cast_response(response, request, return_type)


async def _run_async_request(
    client: httpx.AsyncClient, request: httpx.Request, return_type: type[_T]
) -> _T | None:
    try:
        response = await client.send(request)
    except httpx.TimeoutException:
        logger.error("Request to %s timed out", request.url)
        return None

    return _validate_and_cast_response(response, request, return_type)


def _validate_and_cast_response(
    response: httpx.Response, request: httpx.Request, return_type: type[_T]
) -> _T | None:
    if response.status_code >= HTTPStatus.BAD_REQUEST:
        logger.error(
            "Received status code %s for request to %s: %s",
            response.status_code,
            request.url,
            response.text,
        )
        return None

    if response.text == "":
        payload = {}
    else:
        try:
            payload = response.json()
        except ValueError:
            logger.error(
                "Failed to decode JSON for request to %s: %s",
                request.url,
                response.text,
            )
            return None

    return cast(return_type, payload)
