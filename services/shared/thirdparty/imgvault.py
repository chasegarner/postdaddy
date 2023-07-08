import asyncio
import base64
from dataclasses import dataclass
import logging
from pathlib import Path
from types import TracebackType
from typing import Literal, TypedDict, TypeVar, cast

import httpx

from shared.thirdparty import uploader

_USER_ENDPOINT = "https://api.imgvau.lt/v1/broker/user"
_FILE_ENDPOINT = "https://api.imgvau.lt/v1/file"


logger = logging.getLogger(__name__)


_T = TypeVar("_T")


class _InnerUploadRequest(TypedDict):
    id: str
    url: str
    fields: dict[str, str]


class _UploadFileSuccessResponse(TypedDict):
    status: Literal["success"]
    request: _InnerUploadRequest


class _InnerCompleteFileInfo(TypedDict):
    status: Literal["complete"]
    filename: str
    upload_date: str


class _InnerDeletedFileInfo(TypedDict):
    status: Literal["deleted"]
    filename: str
    upload_date: str
    deleted_date: str


class _InnerWaitingFileInfo(TypedDict):
    status: Literal["waiting"]


class _InnerFailedFileInfo(TypedDict):
    status: Literal["failed"]


class _GetFileInfoSuccessResponse(TypedDict):
    status: Literal["success"]
    file: _InnerCompleteFileInfo | _InnerDeletedFileInfo | _InnerFailedFileInfo | _InnerWaitingFileInfo


class _DeleteFileResponse(TypedDict):
    status: Literal["success"]


@dataclass(frozen=True)
class ImgvaultUploadData:
    id: str
    url: str


@dataclass(frozen=True)
class UserKey:
    user_id: str
    user_secret: str

    def build_authorization_header(self):
        credentials = base64.b64encode(
            f"{self.user_id}:{self.user_secret}".encode()
        ).decode()
        return f"Basic {credentials}"


@dataclass(frozen=True)
class DeletionInfo:
    file_id: str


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

    async def upload_media(self, user_key: UserKey, file_path: Path, keep_audio: bool):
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

            if upload_status_response is None:
                return None

            file_info = upload_status_response["file"]

            if file_info["status"] == "complete":
                return ImgvaultUploadData(
                    token_response["request"]["id"],
                    f"{_FILE_ENDPOINT}/{file_info['filename']}",
                )
            else:
                attempts += 1
                await asyncio.sleep(1)

        return None

    def delete_media(self, user_key: UserKey, file_id: str):
        response = _delete_media(self._client, user_key, file_id)

        if response is None:
            return False

        return True

    async def was_media_deleted(self, user_key: UserKey, file_id: str):
        upload_status_response = await _get_file_info(
            self._async_client, file_id, user_key
        )

        if upload_status_response is None:
            return True

        file = upload_status_response["file"]

        return file["status"] == "deleted"


class ImgvaultUploader(uploader.Uploader[UserKey, DeletionInfo]):
    async def upload_image_async(
        self, authorization: UserKey, path: Path
    ) -> uploader.UploadInformation[DeletionInfo] | None:
        async with Imgvault() as iv:
            result = await iv.upload_media(authorization, path, False)

        if result is None:
            return None

        return uploader.UploadInformation(result.url, DeletionInfo(result.id))

    async def upload_video_async(
        self, authorization: UserKey, path: Path, disable_audio: bool
    ) -> uploader.UploadInformation[DeletionInfo] | None:
        async with Imgvault() as iv:
            result = await iv.upload_media(authorization, path, disable_audio)

        if result is None:
            return None

        return uploader.UploadInformation(result.url, DeletionInfo(result.id))

    def delete_media(self, authorization: UserKey, info: DeletionInfo):
        with Imgvault() as iv:
            return iv.delete_media(authorization, info.file_id)

    async def was_media_deleted_async(self, authorization: UserKey, link: str) -> bool:
        async with Imgvault() as iv:
            id = link.rsplit("/", maxsplit=1)
            file_components = id[-1].split(".")
            return await iv.was_media_deleted(authorization, file_components[0])


async def _get_signed_post_request(client: httpx.AsyncClient, user_key: UserKey):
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
    with open(file_path, mode="rb") as media_file:
        request = httpx.Request(
            "POST", url, data=post_payload, files={"file": media_file}
        )

        try:
            response = await client.send(request)
        except httpx.TimeoutException:
            logger.error("Request to %s timed out", request.url)
            return False

    return response.status_code == 204


async def _get_file_info(client: httpx.AsyncClient, file_id: str, user_key: UserKey):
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


def _delete_media(client: httpx.Client, user_key: UserKey, file_id: str):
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
    if response.status_code >= 400:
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
