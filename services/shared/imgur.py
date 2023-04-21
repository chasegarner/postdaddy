from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import httpx

# TODO (Launch): videos cannot be > 200MB for Imgur
# TODO (Launch): images cannot be > 10MB for Imgur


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


class ImgurClient:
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

    async def upload_image(self, path: Path):
        return await self._upload_image(path, {"type": "file"})

    # TODO: Needs timeout
    async def _upload_image(
        self, file_path: Path, form_data: dict[str, Any]
    ) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with file_path.open(mode="rb") as file_handle:
            response = await self._client.post("https://api.imgur.com/3/image", files=[("image", file_handle)], data=form_data, headers=headers)  # type: ignore
        return cast(ImgurUploadResponse, response.json())

    async def upload_video(self, path: Path, disable_audio: bool):
        return await self._upload_video(
            path, {"type": "file", "disable_audio": int(disable_audio)}
        )

    # TODO: Needs timeout
    async def _upload_video(
        self, file_path: Path, form_data: dict[str, Any]
    ) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with file_path.open(mode="rb") as file_handle:
            response = await self._client.post(  # type: ignore
                "https://api.imgur.com/3/upload",
                files=[("video", file_handle)],
                data=form_data,
                headers=headers,
            )
            return cast(ImgurUploadResponse, response.json())

    def delete_image(self, delete_hash: str):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        try:
            response = self._sync_client.delete(  # type: ignore
                f"https://api.imgur.com/3/image/{delete_hash}",
                headers=headers,
                timeout=5.0,
            )
            return cast(ImgurDeleteResponse, response.json())
        except httpx.TimeoutException:
            return None
