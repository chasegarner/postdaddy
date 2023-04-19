from pathlib import Path
from typing import Any, Literal, TypedDict, cast

import requests

# TODO: videos cannot be > 200MB for Imgur
# TODO: images cannot be > 10MB for Imgur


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
    def __init__(self, client_id: str, session: requests.Session | None = None):
        self._client_id = client_id
        self._session = session or requests

    def upload_image(self, path: Path):
        with path.open(mode="rb") as file_handle:
            image_data = file_handle.read()
        return self._upload_image({"type": "file", "image": image_data})

    # TODO (Launch): The timeout on this needs to be able to handle SQS event timeout
    def _upload_image(self, form_data: dict[str, Any]) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with self._session.post(
            "https://api.imgur.com/3/image", data=form_data, headers=headers
        ) as response:
            return cast(ImgurUploadResponse, response.json())

    def upload_video(self, path: Path, disable_audio: bool):
        return self._upload_video(
            path, {"type": "file", "disable_audio": int(disable_audio)}
        )

    # TODO (Launch): The timeout on this needs to be able to handle SQS event timeout
    def _upload_video(
        self, file_path: Path, form_data: dict[str, Any]
    ) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with file_path.open(mode="rb") as file_handle:
            with self._session.post(
                "https://api.imgur.com/3/upload",
                files=[("video", file_handle)],
                data=form_data,
                headers=headers,
            ) as response:
                print(response.text)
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
