import asyncio
import base64
from dataclasses import dataclass
from http import HTTPStatus
import logging
from pathlib import Path
from types import TracebackType
from typing import Final, Literal, ReadOnly, TypedDict, TypeVar, cast

import httpx

_USER_ENDPOINT: Final = "https://api.imgvau.lt/v1/broker/user"
_FILE_ENDPOINT: Final = "https://api.imgvau.lt/v1/file"


logger: Final = logging.getLogger(__name__)


_T = TypeVar("_T")


class _NewUser(TypedDict):
    id: ReadOnly[str]
    secret: ReadOnly[str]


class _CreateUserResponse(TypedDict):
    status: ReadOnly[Literal["success"]]
    user: ReadOnly[_NewUser]


class _InnerUploadRequest(TypedDict):
    id: ReadOnly[str]
    url: ReadOnly[str]
    fields: ReadOnly[dict[str, str]]


class _UploadFileSuccessResponse(TypedDict):
    status: ReadOnly[Literal["success"]]
    request: ReadOnly[_InnerUploadRequest]


class _InnerCompleteFileInfo(TypedDict):
    status: ReadOnly[Literal["complete"]]
    filename: ReadOnly[str]
    upload_date: ReadOnly[str]


class _InnerDeletedFileInfo(TypedDict):
    status: ReadOnly[Literal["deleted"]]
    filename: ReadOnly[str]
    upload_date: ReadOnly[str]
    deleted_date: ReadOnly[str]


class _InnerWaitingFileInfo(TypedDict):
    status: ReadOnly[Literal["waiting"]]


class _InnerFailedFileInfo(TypedDict):
    status: ReadOnly[Literal["failed"]]


class _GetFileInfoSuccessResponse(TypedDict):
    status: ReadOnly[Literal["success"]]
    file: ReadOnly[
        _InnerCompleteFileInfo
        | _InnerDeletedFileInfo
        | _InnerFailedFileInfo
        | _InnerWaitingFileInfo
    ]


class _DeleteFileResponse(TypedDict):
    status: ReadOnly[Literal["success"]]


@dataclass(frozen=True)
class ImgvaultUploadData:
    id: str
    url: str


@dataclass(frozen=True)
class ImgvaultKey:
    id: str
    secret: str

    def build_authorization_header(self):
        credentials = base64.b64encode(f"{self.id}:{self.secret}".encode()).decode()
        return f"Basic {credentials}"


class Imgvault:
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

    def create_user(self, broker_key: ImgvaultKey, label: str, contact: str):
        return _create_user(self._client, broker_key, label, contact)

    async def upload_media(
        self, user_key: ImgvaultKey, file_path: Path, *, keep_audio: bool
    ):
        token_response = await _get_signed_post_request(self._async_client, user_key)
        if token_response is None:
            return None
        video_upload_response = await _upload_file(
            self._async_client,
            token_response["request"]["url"],
            token_response["request"]["fields"],
            file_path,
        )
        if video_upload_response is False:
            return None

        attempts = 0

        while attempts < 5:
            upload_status_response = await _get_file_info(
                self._async_client, token_response["request"]["id"], user_key
            )

            logger.debug("imgvau.lt file info: %s", upload_status_response)

            if upload_status_response is None:
                return None

            file_info = upload_status_response["file"]

            if file_info["status"] == "complete":
                return ImgvaultUploadData(
                    token_response["request"]["id"],
                    f"https://i.imgvau.lt/{file_info['filename']}",
                )
            else:
                attempts += 1
                await asyncio.sleep(2)

        return None

    def delete_media(self, user_key: ImgvaultKey, file_id: str):
        response = _delete_media(self._client, user_key, file_id)
        return response is not None

    async def was_media_deleted(self, user_key: ImgvaultKey, file_id: str):
        upload_status_response = await _get_file_info(
            self._async_client, file_id, user_key
        )

        if upload_status_response is None:
            return True

        file = upload_status_response["file"]

        return file["status"] == "deleted"


def _create_user(
    client: httpx.Client, broker_key: ImgvaultKey, label: str, contact: str
):
    return _run_request(
        client,
        httpx.Request(
            "POST",
            _USER_ENDPOINT,
            headers={
                "Authorization": broker_key.build_authorization_header(),
            },
            json={"label": label, "contact": contact},
        ),
        _CreateUserResponse,
    )


async def _get_signed_post_request(client: httpx.AsyncClient, user_key: ImgvaultKey):
    return await _run_async_request(
        client,
        httpx.Request(
            "POST",
            _FILE_ENDPOINT,
            headers={
                "Authorization": user_key.build_authorization_header(),
            },
        ),
        _UploadFileSuccessResponse,
    )


async def _upload_file(
    client: httpx.AsyncClient, url: str, post_payload: dict[str, str], file_path: Path
):
    with file_path.open(mode="rb") as media_file:
        request = httpx.Request(
            "POST", url, data=post_payload, files={"file": media_file}
        )

        try:
            response = await client.send(request)
        except httpx.TimeoutException:
            logger.error("Request to %s timed out", request.url)
            return False

    return response.status_code == HTTPStatus.NO_CONTENT


async def _get_file_info(
    client: httpx.AsyncClient, file_id: str, user_key: ImgvaultKey
):
    return await _run_async_request(
        client,
        httpx.Request(
            "GET",
            f"{_FILE_ENDPOINT}/{file_id}",
            headers={
                "Authorization": user_key.build_authorization_header(),
            },
        ),
        _GetFileInfoSuccessResponse,
    )


def _delete_media(client: httpx.Client, user_key: ImgvaultKey, file_id: str):
    return _run_request(
        client,
        httpx.Request(
            "DELETE",
            f"{_FILE_ENDPOINT}/{file_id}",
            headers={
                "Authorization": user_key.build_authorization_header(),
            },
        ),
        _DeleteFileResponse,
    )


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
