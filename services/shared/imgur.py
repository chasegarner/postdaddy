from typing import Any, Optional, Literal, TypedDict, Union, cast

import requests


class _UploadResponseData(TypedDict):
    id: str
    title: Optional[str]
    description: Optional[str]
    datetime: int
    type: str
    animated: bool
    width: int
    height: int
    size: int
    views: int
    bandwidth: int
    vote: Optional[Any]
    favorite: bool
    nsfw: Optional[Any]
    section: Optional[Any]
    account_url: Optional[str]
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


ImgurUploadResponse = Union[ImgurSuccessUploadResponse, ImgurFailureResponse]


class ImgurSuccessDeleteResponse(TypedDict):
    data: bool
    success: Literal[True]
    status: Literal[200]


ImgurDeleteResponse = Union[ImgurSuccessDeleteResponse, ImgurFailureResponse]


class ImgurClient:
    def __init__(self, client_id: str, session: Optional[requests.Session] = None):
        self._client_id = client_id
        self._session = session or requests

    def upload_image(self, path: str):
        with open(path, mode="rb") as file_handle:
            image_data = file_handle.read()
        return self._upload({"type": "file", "image": image_data})

    # TODO: This doesn't work, even with the /upload API
    def upload_video(self, path: str, disable_audio: bool):
        with open(path, mode="rb") as file_handle:
            video_data = file_handle.read()
        return self._upload(
            {"type": "file", "video": video_data, "disable_audio": int(disable_audio)}
        )

    def _upload(self, form_data: dict[str, Any]) -> ImgurUploadResponse:
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with self._session.post(
            "https://api.imgur.com/3/image", data=form_data, headers=headers
        ) as response:
            return cast(ImgurUploadResponse, response.json())

    def delete_image(self, delete_hash: str):
        headers = {"Authorization": f"Client-ID {self._client_id}"}
        with self._session.delete(
            f"https://api.imgur.com/3/image/{delete_hash}", headers=headers
        ) as response:
            return cast(ImgurDeleteResponse, response.json())
