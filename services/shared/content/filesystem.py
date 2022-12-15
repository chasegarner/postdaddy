from enum import Enum
from typing import Any, Optional, TypedDict, cast

from shared.deletion import run_delete_file_event
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_filter import EqFilter
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.principal import Principal
from shared.util import get_iso_time_string


class _ContentType(str, Enum):
    IMAGE = "image"
    GIF = "gif"
    VIDEO = "video"


class _Resolution(TypedDict):
    x: int
    y: int


class _ContentRowKeys(TypedDict):
    pid: str
    sk: str
    sk2: str
    upload_date: str
    last_modified: str


class _ProjectedContentRow(_ContentRowKeys):
    filename: str
    type: _ContentType
    nsfw: bool
    transforms: str  # TODO
    last_posted: str
    tags: set[str]
    times_posted: int
    size: int
    resolution: _Resolution
    uploaded_by: str


class RawFileRecord(_ProjectedContentRow):
    comment: str


class FileRecord(TypedDict):
    id: str
    upload_date: str
    last_modified: str
    filename: str
    type: _ContentType
    nsfw: bool
    url: str
    size: int
    resolution: _Resolution
    last_posted: str
    tags: list[str]
    comment: str


class _MutableFileFields(TypedDict, total=False):
    filename: str
    nsfw: bool
    transforms: str  # TODO
    comment: str
    tags: list[str]


class FileSortBy(str, Enum):
    NAME = "name"
    UPLOAD_DATE = "upload_date"
    LAST_POSTED = "last_posted"


class _IndexInfo(TypedDict):
    name: str
    sk_name: str


_SORT_TO_INDEX_NAME: dict[FileSortBy, _IndexInfo] = {
    FileSortBy.NAME: {"name": "ByFilename", "sk_name": "sk2"},
    FileSortBy.UPLOAD_DATE: {"name": "ByUploadDate", "sk_name": "upload_date"},
    FileSortBy.LAST_POSTED: {"name": "ByLastPostedDate", "sk_name": "last_posted"},
}


class _Filters(TypedDict, total=False):
    filename_starts_with: str
    uploaded_date_range: list[str]
    type: _ContentType
    nsfw: bool
    last_posted_range: list[str]
    tags: list[str]
    posted_to: list[str]


class ContentFilesystem:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        event_manager: Optional[EventManager],
    ):
        self._table_adapter = table_adapter
        self._event_manager = event_manager

    def add_file(self, principal: Principal, file_id: str, content_metadata: Any):
        pass

    def update_file(
        self, principal: Principal, file_id: str, fields: _MutableFileFields
    ):
        update_payload: dict[str, Any] = {}

        file = self._get_raw_file(principal, file_id)

        if not file:
            raise FileDoesNotExistError(file_id)

        # TODO: Validate new filename
        if new_filename := fields.get("filename"):
            update_payload["filename"] = new_filename
            update_payload["sk2"] = _compute_filename_sort_key(
                new_filename, file["upload_date"]
            )

        if (new_nsfw := fields.get("nsfw")) is not None:
            update_payload["nsfw"] = new_nsfw

        # TODO: New transforms

        if (new_comment := fields.get("comment")) is not None:
            update_payload["comment"] = new_comment

        if (new_tags := fields.get("tags")) is not None:
            update_payload["tags"] = set(new_tags)

        # If there are no updates to the file, just return the original file
        if not update_payload:
            return _make_user_visible_file(file)

        update_payload["last_modified"] = get_iso_time_string()

        self._table_adapter.update(
            _make_pkey(principal),
            _make_skey(file_id),
            update_payload,
            strict_update=True,
        )

        return self.get_file_info(principal, file_id)

    def update_file_metadata(
        self,
        principal: Principal,
        file_id: str,
        metadata_key: str,
        updated_values: dict[str, Any],
    ):
        namespaced_metadata: dict[str, Any] = {}
        for key, value in updated_values.items():
            namespaced_metadata["md-" + key] = value

        self._table_adapter.update(
            _make_pkey(principal),
            _make_metadata_skey(file_id, metadata_key),
            namespaced_metadata,
        )

    def delete_file(self, principal: Principal, file_id: str):
        if not self._event_manager:
            raise PreconditionError(
                "Unable to delete file; not connected to events system"
            )
        file = self._get_raw_file(principal, file_id)
        if not file:
            return
        self._table_adapter.delete(_make_pkey(principal), _make_skey(file_id))
        # TODO: Delete the metadata? Maybe keep?
        run_delete_file_event(principal, self._event_manager, file_id)

    def delete_file_metadata(
        self,
        principal: Principal,
        file_id: str,
        metadata_key: str,
    ):
        self._table_adapter.delete(
            _make_pkey(principal), _make_metadata_skey(file_id, metadata_key)
        )

    def get_file_info(self, principal: Principal, file_id: str):
        raw_file = self._get_raw_file(principal, file_id)
        if not raw_file:
            return None
        return _make_user_visible_file(raw_file)

    def _get_raw_file(self, principal: Principal, file_id: str):
        raw_file = self._table_adapter.read(_make_pkey(principal), _make_skey(file_id))
        return cast(Optional[RawFileRecord], raw_file)

    def get_file_metadata(self, principal: Principal, file_id: str, metadata_key: str):
        raw_metadata = self._table_adapter.read(
            _make_pkey(principal), _make_metadata_skey(file_id, metadata_key)
        )

        metadata = cast(Optional[dict[str, Any]], raw_metadata)

        if not metadata:
            return None

        return _unnamespace_metadata(metadata)

    def query_file_metadata(
        self, principal: Principal, file_id: str, metadata_key_prefix: str
    ):
        args = QueryArgsBuilder(_make_pkey(principal)).begins_with(
            "sk", _make_metadata_skey_value(file_id, metadata_key_prefix)
        )
        results = self._table_adapter.query_all(args, task_name="QueryFileMetadata")
        results = cast(list[dict[str, Any]], results)
        return [_unnamespace_metadata(metadata) for metadata in results]

    def query_file_metadata_parallel(
        self,
        principal: Principal,
        file_id: str,
        common_metadata_key_prefix: str,
        suffixes_to_query: list[str],
    ):
        args = QueryArgsBuilder(_make_pkey(principal)).begins_with_many(
            "sk",
            [
                _make_metadata_skey_value(
                    file_id, f"{common_metadata_key_prefix}{suffix}"
                )
                for suffix in suffixes_to_query
            ],
        )
        results = self._table_adapter.query_all_parallel(
            args, task_name="QueryFileMetadataParallel"
        )
        results = cast(list[dict[str, Any]], results)
        return [_unnamespace_metadata(metadata) for metadata in results]

    def get_files(
        self,
        principal: Principal,
        sort_by: FileSortBy,
        ascending: bool,
        filters: _Filters,
    ):
        # index_info = _SORT_TO_INDEX_NAME[sort_by]

        filter_contents: list[Any] = []

        if (nsfw_value := filters.get("nsfw")) is not None:
            filter_contents.append(EqFilter("nsfw", nsfw_value))

        # args = QueryArgsBuilder(
        #     _make_pkey(principal),
        #     index_name=index_name,
        #     ascending=ascending
        # ).exact("")
        # results = self._table_adapter.query(args)

    def get_pending_posts_for_content(self, principal: Principal, file_id: str):
        pass

    def mark_as_posted(self, principal: Principal, file_id: str, subreddit_name: str):
        # Increment "times_posted"
        # Add subreddit to "posted_to" set
        # Update "last_posted" time
        pass


def _make_user_visible_file(file_record: RawFileRecord) -> FileRecord:
    return {
        "id": file_record["sk"],
        "upload_date": file_record["upload_date"],
        "last_modified": file_record["last_modified"],
        "filename": file_record["filename"],
        "type": file_record["type"],
        "nsfw": file_record["nsfw"],
        "url": _make_file_url(file_record["sk"], file_record["transforms"]),
        "size": file_record["size"],
        "resolution": file_record["resolution"],
        "last_posted": file_record["last_posted"],
        "tags": list(file_record["tags"]),
        "comment": file_record["comment"],
    }


def _make_file_url(file_id: str, transforms: Any):
    return ""


def _compute_filename_sort_key(filename: str, upload_date: str):
    return f"{filename.lower()}_{upload_date}"


class FileDoesNotExistError(Exception):
    def __init__(self, file_id: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.file_id = file_id


def _make_pkey(principal: Principal) -> DynamoKey:
    return {"name": "pid", "value": principal.id_key}


def _make_skey(file_id: str) -> DynamoKey:
    return {"name": "sk", "value": file_id}


def _make_metadata_skey(file_id: str, metadata_key: str) -> DynamoKey:
    return {"name": "sk", "value": _make_metadata_skey_value(file_id, metadata_key)}


def _make_metadata_skey_value(file_id: str, metadata_key: str) -> str:
    return f"{file_id}_md_{metadata_key.lower()}"


def _unnamespace_metadata(metadata: dict[str, Any]):
    return {
        key[3:]: value for key, value in metadata.items() if key not in {"pid", "sk"}
    }
