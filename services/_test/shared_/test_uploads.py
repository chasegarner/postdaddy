# pyright: reportUnknownMemberType=false
# pyright: reportUnknownParameterType=false
# pyright: reportUnknownVariableType=false
# ruff: noqa: PLR2004

from pathlib import Path
from typing import TYPE_CHECKING
from unittest.mock import MagicMock

import pytest

from shared.aws.dynamo import DynamoAdapter
from shared.principal import SimplePrincipal
from shared.thirdparty.uploader import Uploader, UploadInformation
from shared.uploads import UploadHandler

if TYPE_CHECKING:
    from shared.content.filesystem import FileRecord


@pytest.fixture
def mock_uploader():
    return MagicMock(spec=Uploader)


@pytest.fixture
def mock_dynamo_adapter():
    return MagicMock(spec=DynamoAdapter)


@pytest.fixture
def fake_principal():
    return SimplePrincipal("entity", "context_id")


@pytest.fixture
def upload_handler(mock_uploader: MagicMock, mock_dynamo_adapter: MagicMock):
    return UploadHandler(
        inner_uploader=mock_uploader,
        provider_name="imgur",
        table_adapter=mock_dynamo_adapter,
    )


@pytest.mark.asyncio
async def test_upload_media(
    upload_handler: UploadHandler[None, str],
    mock_uploader: MagicMock,
    mock_dynamo_adapter: MagicMock,
    fake_principal: SimplePrincipal,
):
    file_record: FileRecord = {
        "id": "123",
        "type": "image",
        "mime": "image/jpeg",
        "upload_date": "",
        "last_modified": "",
        "filename": "test",
        "classification": "adult",
        "url": "https://cdn.com/image.jpg",
        "original_url": "",
        "preview_url": "",
        "size": 100,
        "last_posted": None,
        "tags": [],
        "comment": "",
        "image": {"transforms": None, "resolution": {"x": 100, "y": 100}},
    }
    file_path = Path("path/to/image.jpg")
    mock_upload_result = UploadInformation(
        link="http://example.com/image.jpg", deletion_info="deletion_info"
    )

    mock_uploader.upload_image_async.return_value = mock_upload_result

    url = await upload_handler.upload_media(fake_principal, file_record, file_path)

    mock_uploader.upload_image_async.assert_called_once_with(None, file_path)
    mock_dynamo_adapter.write.assert_called()

    assert url == "http://example.com/image.jpg"


def test_get_previous_upload_url(
    upload_handler: UploadHandler[None, str],
    mock_dynamo_adapter: MagicMock,
    fake_principal: SimplePrincipal,
):
    file_id = "1"
    mock_dynamo_adapter.read.return_value = {
        "pid": fake_principal.id,
        "sk": "sk",
        "media_url": "http://example.com/image.jpg",
    }

    url = upload_handler.get_previous_upload_url(fake_principal, file_id)

    assert url == "http://example.com/image.jpg"
    mock_dynamo_adapter.read.assert_called()


def test_increment_completed_post_count_for_media(
    upload_handler: UploadHandler[None, str],
    mock_dynamo_adapter: MagicMock,
    fake_principal: SimplePrincipal,
):
    url = "http://example.com/image.jpg"

    upload_handler.increment_completed_post_count_for_media(fake_principal, url)

    mock_dynamo_adapter.increment.assert_called()


def test_get_content_data(
    upload_handler: UploadHandler[None, str],
    mock_dynamo_adapter: MagicMock,
    fake_principal: SimplePrincipal,
):
    url = "http://example.com/image.jpg"
    mock_dynamo_adapter.read.return_value = {
        "pid": fake_principal.id,
        "sk": "sk",
        "deletion_data": "deletion_info",
        "deleted": False,
        "linked_post_count": 5,
    }

    info = upload_handler.get_content_data(fake_principal, url)

    assert info is not None
    assert info["linked_post_count"] == 5
    assert not info["deleted"]
    mock_dynamo_adapter.read.assert_called()


def test_delete_content(
    upload_handler: UploadHandler[None, str],
    mock_dynamo_adapter: MagicMock,
    fake_principal: SimplePrincipal,
    mock_uploader: MagicMock,
):
    url = "http://example.com/image.jpg"
    mock_dynamo_adapter.read.return_value = {
        "pid": fake_principal.id,
        "sk": "sk",
        "deletion_data": "deletion_info",
        "deleted": False,
        "linked_post_count": 5,
    }

    upload_handler.delete_content(fake_principal, url)

    mock_uploader.delete_media.assert_called_once_with(None, "deletion_info")
    mock_dynamo_adapter.update.assert_called()


@pytest.mark.asyncio
async def test_was_previous_upload_deleted(
    upload_handler: UploadHandler[None, str], mock_uploader: MagicMock
):
    url = "http://test.com/image.jpg"

    mock_uploader.was_media_deleted_async.return_value = True

    result = await upload_handler.was_previous_upload_deleted(url)

    assert result
    mock_uploader.was_media_deleted_async.assert_called_once_with(None, url)
