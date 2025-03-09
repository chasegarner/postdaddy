from decimal import Decimal
from pathlib import Path
from typing import Generic, Literal, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter, DynamoKey
from shared.content.filesystem import FileRecord
from shared.principal import SimplePrincipal
from shared.thirdparty.uploader import AuthorizationInfo, DeletionInfo, Uploader

KnownProvider = Literal["imgur", "redgifs", "imgvault"]


class _PreviousUploadRecord(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    media_url: ReadOnly[str]


class _UploadDeletionRecord(TypedDict, Generic[DeletionInfo]):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    deletion_data: ReadOnly[DeletionInfo | None]
    deleted: ReadOnly[bool]
    linked_post_count: ReadOnly[int | Decimal]


class UserVisibleDeletionData(TypedDict):
    linked_post_count: ReadOnly[int]
    deleted: ReadOnly[bool]


class UploadHandler(Generic[AuthorizationInfo, DeletionInfo]):
    def __init__(
        self,
        *,
        authorization: AuthorizationInfo = None,
        inner_uploader: Uploader[AuthorizationInfo, DeletionInfo],
        provider_name: KnownProvider,
        table_adapter: DynamoAdapter,
    ):
        self._authorization = authorization
        self._uploader = inner_uploader
        self._table_adapter = table_adapter
        self._provider_name: KnownProvider = provider_name

    async def upload_media(
        self, principal: SimplePrincipal, file_record: FileRecord, file_path: Path
    ):
        if file_record["type"] == "animation":
            result = await self._uploader.upload_video_async(
                self._authorization, file_path, disable_audio=True
            )
        elif file_record["type"] == "image":
            result = await self._uploader.upload_image_async(
                self._authorization, file_path
            )
        else:
            result = await self._uploader.upload_video_async(
                self._authorization, file_path, disable_audio=False
            )

        if result is None:
            return None

        self._write_master_media_record(principal, file_record["id"], result.link)
        self._write_upload_deletion_record(principal, result.link, result.deletion_info)

        return result.link

    def _write_master_media_record(
        self, principal: SimplePrincipal, file_id: str, url: str
    ):
        record: _PreviousUploadRecord = {
            "pid": _make_partition_key_string(principal),
            "sk": _make_previous_upload_record_sort_key_string(
                file_id, self._provider_name
            ),
            "media_url": url,
        }
        self._table_adapter.write(record)

    def get_previous_upload_url(self, principal: SimplePrincipal, file_id: str):
        record = self._table_adapter.read(
            _make_partition_key(principal),
            _make_previous_upload_record_sort_key(file_id, self._provider_name),
        )

        if not record:
            return None

        record = cast(_PreviousUploadRecord, record)

        return record["media_url"]

    def _write_upload_deletion_record(
        self, principal: SimplePrincipal, url: str, deletion_data: DeletionInfo | None
    ):
        record: _UploadDeletionRecord[DeletionInfo] = {
            "pid": _make_partition_key_string(principal),
            "sk": _make_upload_delete_record_sort_key_string(self._provider_name, url),
            "deletion_data": deletion_data,
            "deleted": False,
            "linked_post_count": 1,
        }
        self._table_adapter.write(record)

    def _get_upload_deletion_record(self, principal: SimplePrincipal, url: str):
        record = self._table_adapter.read(
            _make_partition_key(principal),
            _make_upload_delete_record_sort_key(self._provider_name, url),
        )

        if not record:
            return None

        return cast(_UploadDeletionRecord[DeletionInfo], record)

    def increment_completed_post_count_for_media(
        self, principal: SimplePrincipal, url: str
    ):
        self._table_adapter.increment(
            _make_partition_key(principal),
            _make_upload_delete_record_sort_key(self._provider_name, url),
            "linked_post_count",
        )

    def get_content_data(self, principal: SimplePrincipal, url: str):
        record = self._get_upload_deletion_record(principal, url)
        if not record:
            return None
        info: UserVisibleDeletionData = {
            "linked_post_count": int(record["linked_post_count"]),
            "deleted": record["deleted"],
        }
        return info

    def delete_content(self, principal: SimplePrincipal, url: str):
        record = self._get_upload_deletion_record(principal, url)
        if not record:
            return
        if record["deletion_data"] is None:
            return
        self._uploader.delete_media(self._authorization, record["deletion_data"])
        self._table_adapter.update(
            _make_partition_key(principal),
            _make_upload_delete_record_sort_key(self._provider_name, url),
            {"deleted": True},
        )

    async def was_previous_upload_deleted(self, url: str):
        return await self._uploader.was_media_deleted_async(self._authorization, url)


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": "pid", "value": _make_partition_key_string(principal)}


def _make_partition_key_string(principal: SimplePrincipal):
    return principal.id


def _make_previous_upload_record_sort_key(
    file_id: str, provider_name: str
) -> DynamoKey:
    return {
        "name": "sk",
        "value": _make_previous_upload_record_sort_key_string(file_id, provider_name),
    }


def _make_previous_upload_record_sort_key_string(file_id: str, provider_name: str):
    return f"latest_upload_{file_id}_{provider_name}"


def _make_upload_delete_record_sort_key(provider_name: str, url: str) -> DynamoKey:
    return {
        "name": "sk",
        "value": _make_upload_delete_record_sort_key_string(provider_name, url.lower()),
    }


def _make_upload_delete_record_sort_key_string(provider_name: str, url: str):
    return f"{provider_name}_{url.lower()}"
