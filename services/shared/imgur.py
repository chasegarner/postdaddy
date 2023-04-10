from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import requests


class _UploadResponseData(TypedDict):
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
    account_id: int
    is_ad: bool
    in_most_viral: bool
    has_sound: bool
    tags: list[str]
    ad_type: int
    ad_url: str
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
    def __init__(self, client_id: str, session: requests.Session | None = None):
        self._client_id = client_id
        self._session = session or requests

    def upload_image(self, path: Path):
        with path.open(mode="rb") as file_handle:
            image_data = file_handle.read()
        return self._upload({"type": "file", "image": image_data})

    # TODO (Launch): This doesn't work, even with the /upload API
    def upload_video(self, path: Path, disable_audio: bool):
        with path.open(mode="rb") as file_handle:
            video_data = file_handle.read()
        return self._upload(
            {"type": "file", "video": video_data, "disable_audio": int(disable_audio)}
        )

    # TODO (Launch): The timeout on this needs to be able to handle SQS event timeout
    def _upload(self, form_data: dict[str, Any]) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with self._session.post(
            "https://api.imgur.com/3/image", data=form_data, headers=headers
        ) as response:
            return cast(ImgurUploadResponse, response.json())

    def delete_image(self, delete_hash: str):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        try:
            with self._session.delete(
                f"https://api.imgur.com/3/image/{delete_hash}",
                headers=headers,
                timeout=5,
            ) as response:
                return cast(ImgurDeleteResponse, response.json())
        except requests.Timeout:
            return None
