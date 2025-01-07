from http import HTTPStatus
import logging
from pathlib import Path
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

import httpx

from shared.thirdparty.uploader import Uploader, UploadInformation

# TODO (Launch): videos cannot be > 200MB for Imgur
# TODO (Launch): images cannot be > 10MB for Imgur


logger: Final = logging.getLogger(__name__)


class _Processing(TypedDict):
    status: ReadOnly[Literal["pending"]]


class _UploadResponseData(TypedDict):
    id: ReadOnly[str]
    title: ReadOnly[str | None]
    description: ReadOnly[str | None]
    datetime: ReadOnly[int]
    type: ReadOnly[str]
    animated: ReadOnly[bool]
    width: ReadOnly[int]
    height: ReadOnly[int]
    size: ReadOnly[int]
    views: ReadOnly[int]
    bandwidth: ReadOnly[int]
    vote: ReadOnly[Any | None]
    favorite: ReadOnly[bool]
    nsfw: ReadOnly[Any | None]
    section: ReadOnly[Any | None]
    account_url: ReadOnly[str | None]
    account_id: ReadOnly[int | None]
    is_ad: ReadOnly[bool]
    in_most_viral: ReadOnly[bool]
    has_sound: ReadOnly[bool]
    tags: ReadOnly[list[str]]
    ad_type: ReadOnly[int | None]
    ad_url: ReadOnly[str | None]
    edited: ReadOnly[str]
    in_gallery: ReadOnly[bool]
    deletehash: ReadOnly[str]
    name: ReadOnly[str]
    link: ReadOnly[str]
    mp4: ReadOnly[NotRequired[str]]
    hls: ReadOnly[NotRequired[Literal[""]]]
    processing: ReadOnly[NotRequired[_Processing]]


class ImgurSuccessUploadResponse(TypedDict):
    data: ReadOnly[_UploadResponseData]
    success: ReadOnly[Literal[True]]
    status: ReadOnly[Literal[200]]


class _ImgurErrorResponseData(TypedDict):
    error: ReadOnly[str]
    request: ReadOnly[str]
    method: ReadOnly[str]


class ImgurFailureResponse(TypedDict):
    data: ReadOnly[_ImgurErrorResponseData]
    success: ReadOnly[Literal[False]]
    status: ReadOnly[int]


ImgurUploadResponse = ImgurSuccessUploadResponse | ImgurFailureResponse


class ImgurSuccessDeleteResponse(TypedDict):
    data: ReadOnly[bool]
    success: ReadOnly[Literal[True]]
    status: ReadOnly[Literal[200]]


ImgurDeleteResponse = ImgurSuccessDeleteResponse | ImgurFailureResponse


class ImgurClient(Uploader[None, str]):
    def __init__(
        self,
        client_id: str,
        *,
        async_client: httpx.AsyncClient | None = None,
        sync_client: httpx.Client | None = None,
    ):
        self._client_id = client_id
        self._client = async_client or httpx.AsyncClient()
        self._sync_client = sync_client or httpx.Client()

    async def upload_image_async(self, authorization: None, path: Path):
        return await self._upload_image_async(path, {"type": "file"})

    async def _upload_image_async(self, file_path: Path, form_data: dict[str, Any]):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with file_path.open(mode="rb") as file_handle:
            response = await self._client.post(
                "https://api.imgur.com/3/image",
                files=[("image", file_handle)],
                data=form_data,
                headers=headers,
            )
        response_data = cast(ImgurUploadResponse, response.json())
        if response_data["success"] is True:
            return UploadInformation(
                response_data["data"]["link"], response_data["data"]["deletehash"]
            )
        logger.error("Failed to upload image to Imgur; response is %s", response_data)
        return None

    async def upload_video_async(
        self, authorization: None, path: Path, *, disable_audio: bool
    ):
        return await self._upload_video_async(
            authorization, path, {"type": "file", "disable_audio": int(disable_audio)}
        )

    async def _upload_video_async(
        self, authorization: None, file_path: Path, form_data: dict[str, Any]
    ):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with file_path.open(mode="rb") as file_handle:
            response = await self._client.post(
                "https://api.imgur.com/3/upload",
                files=[("video", file_handle)],
                data=form_data,
                headers=headers,
            )
        response_data = cast(ImgurUploadResponse, response.json())
        if response_data["success"] is True:
            return UploadInformation(
                response_data["data"]["link"], response_data["data"]["deletehash"]
            )
        logger.error("Failed to upload video to Imgur; response is %s", response_data)
        return None

    def delete_media(self, authorization: None, info: str | None):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        try:
            response = self._sync_client.delete(
                f"https://api.imgur.com/3/image/{info}",
                headers=headers,
                timeout=5.0,
            )
        except httpx.TimeoutException:
            return False
        response_data = cast(ImgurDeleteResponse, response.json())
        try:
            if response_data["success"] is True:
                return True
        except Exception:
            logger.error("Imgur response is not in the expected format")
        logger.error("Failed to delete media from Imgur; response is %s", response_data)
        return False

    async def was_media_deleted_async(self, authorization: None, link: str):
        response = await self._client.get(
            link,
        )
        return response.status_code != HTTPStatus.OK
