# pyright: reportGeneralTypeIssues=false
# pyright: reportOptionalSubscript=false
# pyright: reportUnknownLambdaType=false
# pyright: reportUnknownVariableType=false

import pathlib
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from trycast import trycast

from shared.imgur import ImgurClient, ImgurDeleteResponse, ImgurUploadResponse


@pytest.fixture
def mock_async_session():
    return MagicMock(spec=httpx.AsyncClient)


@pytest.fixture
def mock_sync_session():
    return MagicMock(spec=httpx.Client)


@pytest.fixture
def imgur_client(mock_async_session: MagicMock, mock_sync_session: MagicMock):
    return ImgurClient(
        "fake_client_id", async_client=mock_async_session, sync_client=mock_sync_session
    )


@pytest.fixture
def test_image_path(tmp_path: pathlib.Path):
    image_path = tmp_path / "test_image.png"
    image_path.write_bytes(b"fake_image_data")
    return image_path


@pytest.fixture
def test_video_path(tmp_path: pathlib.Path):
    video_path = tmp_path / "test_video.mp4"
    video_path.write_bytes(b"fake_video_data")
    return video_path


@pytest.fixture
def fake_upload_response() -> ImgurUploadResponse:
    return {
        "data": {
            "id": "123",
            "title": None,
            "description": None,
            "datetime": 1600000000,
            "type": "image/png",
            "animated": False,
            "width": 100,
            "height": 100,
            "size": 10000,
            "views": 10,
            "bandwidth": 100000,
            "vote": None,
            "favorite": False,
            "nsfw": None,
            "section": None,
            "account_url": None,
            "account_id": 0,
            "is_ad": False,
            "in_most_viral": False,
            "has_sound": False,
            "tags": [],
            "ad_type": 0,
            "ad_url": "",
            "edited": "0",
            "in_gallery": False,
            "deletehash": "delete_me",
            "name": "test_image.png",
            "link": "https://i.imgur.com/test_image.png",
        },
        "success": True,
        "status": 200,
    }


@pytest.fixture
def fake_delete_response():
    return {"data": True, "success": True, "status": 200}


@pytest.mark.asyncio
async def test_upload_image(
    mock_async_session: MagicMock,
    imgur_client: ImgurClient,
    test_image_path: pathlib.Path,
    fake_upload_response: ImgurUploadResponse,
):
    mock_async_session.post = AsyncMock(
        return_value=MagicMock(
            json=MagicMock(return_value=fake_upload_response),
            __enter__=lambda x: x,
            __exit__=lambda x, y, z, a: None,
        )
    )
    response = await imgur_client.upload_image(test_image_path)

    assert trycast(ImgurUploadResponse, response)
    assert response["success"] == True
    assert response["status"] == 200
    assert response["data"]["id"] == "123"


@pytest.mark.asyncio
async def test_upload_video(
    mock_async_session: MagicMock,
    imgur_client: ImgurClient,
    test_video_path: pathlib.Path,
    fake_upload_response: ImgurUploadResponse,
):
    mock_async_session.post = AsyncMock(
        return_value=MagicMock(
            json=MagicMock(return_value=fake_upload_response),
            __enter__=lambda x: x,
            __exit__=lambda x, y, z, a: None,
        )
    )
    response = await imgur_client.upload_video(test_video_path, disable_audio=True)

    assert trycast(ImgurUploadResponse, response)


def test_delete_image(
    mock_sync_session: MagicMock,
    imgur_client: ImgurClient,
    fake_delete_response: ImgurDeleteResponse,
):
    mock_sync_session.delete = MagicMock(
        return_value=MagicMock(
            json=MagicMock(return_value=fake_delete_response),
            __enter__=lambda x: x,
            __exit__=lambda x, y, z, a: None,
        )
    )
    response = imgur_client.delete_image("delete_me")

    assert trycast(ImgurDeleteResponse, response)
    assert response["success"] == True
    assert response["status"] == 200
    assert response["data"] == True


def test_delete_image_timeout(mock_sync_session: MagicMock, imgur_client: ImgurClient):
    mock_sync_session.delete = MagicMock(
        side_effect=httpx.TimeoutException(message="Oh no"),
        return_value=MagicMock(
            json=MagicMock(return_value={}),
            __enter__=lambda x: x,
            __exit__=lambda x, y, z, a: None,
        ),
    )
    response = imgur_client.delete_image("delete_me")

    assert response is None


def test_delete_image_failure(mock_sync_session: MagicMock, imgur_client: ImgurClient):
    fake_failure_response = {
        "data": {
            "error": "Unable to delete the image.",
            "request": "/3/image/delete_me",
            "method": "DELETE",
        },
        "success": False,
        "status": 400,
    }

    mock_sync_session.delete = MagicMock(
        return_value=MagicMock(
            json=MagicMock(return_value=fake_failure_response),
            __enter__=lambda x: x,
            __exit__=lambda x, y, z, a: None,
        )
    )
    response = imgur_client.delete_image("delete_me")

    assert trycast(ImgurDeleteResponse, response)
    assert response["success"] == False
    assert response["status"] == 400
    assert response["data"]["error"] == "Unable to delete the image."
