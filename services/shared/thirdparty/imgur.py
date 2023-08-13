from http import HTTPStatus
import logging
from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import httpx

from shared.thirdparty.uploader import Uploader, UploadInformation

# TODO (Launch): videos cannot be > 200MB for Imgur
# TODO (Launch): images cannot be > 10MB for Imgur


logger = logging.getLogger(__name__)


class _Processing(TypedDict):
    status: Literal["pending"]


# These fields appear when uploading video
class _OptionalUploadResponseDate(TypedDict, total=False):
    mp4: str
    hls: Literal[""]
    processing: _Processing


class _UploadResponseData(_OptionalUploadResponseDate):
    id: str
    title: str | None
    description: str | None
    datetime: int
    type: str
    animated: bool
    width: int
    height: int
    size: int
    views: int
    bandwidth: int
    vote: Any | None
    favorite: bool
    nsfw: Any | None
    section: Any | None
    account_url: str | None
    account_id: int | None
    is_ad: bool
    in_most_viral: bool
    has_sound: bool
    tags: list[str]
    ad_type: int | None
    ad_url: str | None
    edited: str
    in_gallery: bool
    deletehash: str
    name: str
    link: str


class ImgurSuccessUploadResponse(TypedDict):
    data: _UploadResponseData
    success: Literal[True]
    status: Literal[200]


class _ImgurErrorResponseData(TypedDict):
    error: str
    request: str
    method: str


class ImgurFailureResponse(TypedDict):
    data: _ImgurErrorResponseData
    success: Literal[False]
    status: int


ImgurUploadResponse = ImgurSuccessUploadResponse | ImgurFailureResponse


class ImgurSuccessDeleteResponse(TypedDict):
    data: bool
    success: Literal[True]
    status: Literal[200]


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
        self, authorization: None, path: Path, disable_audio: bool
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
        except:
            logger.error("Imgur response is not in the expected format")
        logger.error("Failed to delete media from Imgur; response is %s", response_data)
        return False

    async def was_media_deleted_async(self, authorization: None, link: str):
        response = await self._client.get(
            link,
        )
        return response.status_code != HTTPStatus.OK
