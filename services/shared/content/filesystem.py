import logging
import time
from typing import Any, Literal, Optional, TypedDict, cast

from shared.deletion import run_delete_file_event
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder, QueryOpArgs
from shared.dynamo_filter import (
    AndFilter,
    BeginsWithFunctionFilter,
    EqFilter,
    Filter,
    InFilter,
)
from shared.error import InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.util import get_iso_time_string


logger = logging.getLogger(__name__)


ContentType = Literal["image", "video", "audio", "other"]
ContentSource = Literal["uploadcare"]


class _Resolution(TypedDict):
    x: int
    y: int


class _ImageProperties(TypedDict):
    resolution: _Resolution
    transforms: str  # TODO


class _VideoProperties(TypedDict):
    resolution: _Resolution


class _ContentTypeMixin(TypedDict, total=False):
    image: _ImageProperties
    video: _VideoProperties


class _ContentRowKeys(TypedDict):
    pid: str
    sk: str
    sk2: str
    upload_date: str
    last_modified: str


class RawFileRecord(_ContentRowKeys, _ContentTypeMixin):
    filename: str
    type: ContentType
    mime: str
    nsfw: bool
    last_posted: Optional[str]
    tags: Optional[set[str]]
    times_posted: int
    size: int
    uploaded_by: str
    source: ContentSource
    comment: str


class FileRecord(_ContentTypeMixin):
    id: str
    upload_date: str
    last_modified: str
    filename: str
    type: ContentType
    nsfw: bool
    url: str
    size: int
    last_posted: Optional[str]
    tags: list[str]
    comment: str


class Files(TypedDict):
    files: list[FileRecord]
    next_args: Optional[QueryOpArgs]


class NewFileAttributes(_ContentTypeMixin):
    uploaded_by: str
    upload_date: str
    filename: str
    type: ContentType
    mime: str
    nsfw: bool
    size: int
    tags: list[str]
    comment: str
    source: ContentSource


class _MutableFileFields(TypedDict, total=False):
    filename: str
    nsfw: bool
    transforms: str  # TODO
    comment: str
    tags: list[str]


FileSortBy = Literal["name", "upload_date", "last_posted"]
UploadStatusCode = Literal[
    "success", "bad_token", "bad_type", "infected", "not_available"
]


class UploadStatusRow(TypedDict):
    pid: str
    sk: Literal["upload_status"]
    code: UploadStatusCode
    ttl: int


# class FileSortBy(str, Enum):
#     NAME = "name"
#     UPLOAD_DATE = "upload_date"
#     LAST_POSTED = "last_posted"


class _IndexInfo(TypedDict):
    name: str
    sk_name: str


_SORT_TO_INDEX_NAME: dict[FileSortBy, _IndexInfo] = {
    "name": {"name": "ByFilename", "sk_name": "sk2"},
    "upload_date": {"name": "ByUploadDate", "sk_name": "upload_date"},
    "last_posted": {"name": "ByLastPostedDate", "sk_name": "last_posted"},
}


class _Filters(TypedDict, total=False):
    filename_starts_with: str
    nsfw: bool
    tags: list[str]
    mime_types: list[str]
    types: ContentType
    # TODO: Future filters
    # uploaded_date_range: list[str]
    # last_posted_range: list[str]
    # posted_to: list[str]


class ContentFilesystem:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        event_manager: Optional[EventManager],
    ):
        self._table_adapter = table_adapter
        self._event_manager = event_manager

    def add_file(
        self, principal_id: str, file_id: str, file_attributes: NewFileAttributes
    ):
        record: RawFileRecord = {
            "pid": principal_id,
            "sk": file_id,
            "sk2": _compute_filename_sort_key(
                file_attributes["filename"], file_attributes["upload_date"]
            ),
            "upload_date": file_attributes["upload_date"],
            "last_modified": file_attributes["upload_date"],
            "filename": file_attributes["filename"],
            "nsfw": file_attributes["nsfw"],
            "last_posted": "never",
            "times_posted": 0,
            "uploaded_by": file_attributes["uploaded_by"],
            "comment": file_attributes["comment"],
            "size": file_attributes["size"],
            "tags": set(file_attributes["tags"])
            if file_attributes["tags"] != []
            else None,
            "type": file_attributes["type"],
            "mime": file_attributes["mime"],
            "source": file_attributes["source"],
        }

        if file_attributes["type"] == "image":
            try:
                record["image"] = file_attributes["image"]
            except KeyError:
                raise PreconditionError("New image file is missing image attributes")

        if file_attributes["type"] == "video":
            try:
                record["video"] = file_attributes["video"]
            except KeyError:
                raise PreconditionError("New video file is missing video attributes")

        self._table_adapter.write(record)

    def record_file_upload_status(self, file_id: str, code: UploadStatusCode):
        upload_status_row: UploadStatusRow = {
            "pid": f"file_{file_id}",
            "sk": "upload_status",
            "code": code,
            "ttl": int(time.time()) + (60 * 5),
        }
        self._table_adapter.write(upload_status_row)

    def get_upload_status_codes(
        self, file_ids: list[str]
    ) -> dict[str, UploadStatusCode]:
        results = self._table_adapter.batch_read(
            [{"pid": f"file_{file_id}", "sk": "upload_status"} for file_id in file_ids]
        )
        results = cast(list[UploadStatusRow], results)
        populated_results: dict[str, UploadStatusCode] = {
            result["pid"].removeprefix("file_"): result["code"] for result in results
        }
        for file_id in file_ids:
            if file_id not in populated_results:
                populated_results[file_id] = "not_available"
        return populated_results

    def update_file(self, principal_id: str, file_id: str, fields: _MutableFileFields):
        update_payload: dict[str, Any] = {}

        file = self._get_raw_file(principal_id, file_id)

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
            _make_pkey(principal_id),
            _make_skey(file_id),
            update_payload,
            strict_update=True,
        )

        return self.get_file_info(principal_id, file_id)

    def update_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
        updated_values: dict[str, Any],
    ):
        namespaced_metadata: dict[str, Any] = {}
        for key, value in updated_values.items():
            namespaced_metadata["md-" + key] = value

        self._table_adapter.update(
            _make_pkey(principal_id),
            _make_metadata_skey(file_id, metadata_key),
            namespaced_metadata,
        )

    def delete_file(self, principal_id: str, file_id: str):
        if not self._event_manager:
            raise PreconditionError(
                "Unable to delete file; not connected to events system"
            )
        file = self._get_raw_file(principal_id, file_id)
        if not file:
            return
        self._table_adapter.delete(_make_pkey(principal_id), _make_skey(file_id))
        # TODO: Delete the metadata? Maybe keep?
        run_delete_file_event(principal_id, self._event_manager, file_id)

    def delete_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
    ):
        self._table_adapter.delete(
            _make_pkey(principal_id), _make_metadata_skey(file_id, metadata_key)
        )

    def get_file_info(self, principal_id: str, file_id: str):
        raw_file = self._get_raw_file(principal_id, file_id)
        if not raw_file:
            return None
        return _make_user_visible_file(raw_file)

    def _get_raw_file(self, principal_id: str, file_id: str):
        raw_file = self._table_adapter.read(
            _make_pkey(principal_id), _make_skey(file_id)
        )
        return cast(Optional[RawFileRecord], raw_file)

    def get_file_metadata(self, principal_id: str, file_id: str, metadata_key: str):
        raw_metadata = self._table_adapter.read(
            _make_pkey(principal_id), _make_metadata_skey(file_id, metadata_key)
        )

        metadata = cast(Optional[dict[str, Any]], raw_metadata)

        if not metadata:
            return None

        return _unnamespace_metadata(metadata)

    def query_file_metadata(
        self, principal_id: str, file_id: str, metadata_key_prefix: str
    ):
        args = QueryArgsBuilder(_make_pkey(principal_id)).begins_with(
            "sk", _make_metadata_skey_value(file_id, metadata_key_prefix)
        )
        results = self._table_adapter.query_all(args, task_name="QueryFileMetadata")
        results = cast(list[dict[str, Any]], results)
        return [_unnamespace_metadata(metadata) for metadata in results]

    def query_file_metadata_parallel(
        self,
        principal_id: str,
        file_id: str,
        common_metadata_key_prefix: str,
        suffixes_to_query: list[str],
    ):
        args = QueryArgsBuilder(_make_pkey(principal_id)).begins_with_many(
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
        principal_id: str,
        sort_by: FileSortBy,
        ascending: bool,
        filters: _Filters,
    ):
        index_info = _SORT_TO_INDEX_NAME[sort_by]

        filter_contents: list[Filter] = []

        filename_starts_with = filters.get("filename_starts_with")

        if sort_by != "name" and filename_starts_with is not None:
            filter_contents.append(
                BeginsWithFunctionFilter("sk2", filename_starts_with.lower())
            )

        if (nsfw_value := filters.get("nsfw")) is not None:
            filter_contents.append(EqFilter("nsfw", nsfw_value))

        if (mime_types := filters.get("mime_types")) is not None:
            filter_contents.append(
                InFilter("mime", [mime_type.lower() for mime_type in mime_types])
            )

        if (content_types := filters.get("types")) is not None:
            filter_contents.append(
                InFilter(
                    "mime", [content_type.lower() for content_type in content_types]
                )
            )

        if (tags := filters.get("tags")) is not None:
            filter_contents.append(AndFilter([InFilter("tags", [tag]) for tag in tags]))

        args_builder = QueryArgsBuilder(
            _make_pkey(principal_id),
            index_name=index_info["name"],
            ascending=ascending,
            filter=AndFilter(filter_contents) if filter_contents else None,
        )

        if sort_by == "name" and filename_starts_with is not None:
            args = args_builder.begins_with(
                index_info["sk_name"], filename_starts_with.lower()
            )
        else:
            args = args_builder.all()

        return self._get_files_common(args)

    def get_files_subsequent(self, principal_id: str, query_args: QueryOpArgs):
        # TODO: Probably should HMAC the cursor as well, have a common library for this
        # Maybe a timestamp so that old cursors can't be used?
        query_owner = query_args["partition_key"]["value"]
        if query_owner != principal_id:
            logger.warning(
                "Security warning: Principal %s attempted to access a cursor belonging to principal %s; someone's probably meddling",
                principal_id,
                query_owner,
            )
            raise InvalidInputError("Bad cursor")

        return self._get_files_common(query_args)

    def _get_files_common(self, query_args: QueryOpArgs) -> Files:
        raw_results = self._table_adapter.query(query_args)
        results = cast(list[RawFileRecord], raw_results["Items"])
        results = [_make_user_visible_file(record) for record in results]

        if (last_key := raw_results.get("LastEvaluatedKey")) is None:
            new_query_args = None
        else:
            new_query_args = query_args.copy()
            new_query_args["last_key"] = last_key

        return {"files": results, "next_args": new_query_args}

    def get_pending_posts_for_content(self, principal_id: str, file_id: str):
        pass

    def mark_as_posted(self, principal_id: str, file_id: str, subreddit_name: str):
        # Increment "times_posted"
        # Add subreddit to "posted_to" set
        # Update "last_posted" time
        pass


def _make_user_visible_file(file_record: RawFileRecord) -> FileRecord:
    user_visible_file: FileRecord = {
        "id": file_record["sk"],
        "upload_date": file_record["upload_date"],
        "last_modified": file_record["last_modified"],
        "filename": file_record["filename"],
        "type": file_record["type"],
        "nsfw": file_record["nsfw"],
        "url": _make_file_url(file_record),
        "size": file_record["size"],
        "last_posted": file_record["last_posted"],
        "tags": list(file_record["tags"]) if file_record["tags"] is not None else [],
        "comment": file_record["comment"],
    }

    if file_record["type"] == "image":
        try:
            user_visible_file["image"] = file_record["image"]
        except KeyError:
            raise PreconditionError(
                "Image %s:%s doesn't contain image properties",
                file_record["pid"],
                file_record["sk"],
            )
    elif file_record["type"] == "video":
        try:
            user_visible_file["video"] = file_record["video"]
        except KeyError:
            raise PreconditionError(
                "Video %s:%s doesn't contain video properties",
                file_record["pid"],
                file_record["sk"],
            )

    return user_visible_file


def _make_file_url(file_record: RawFileRecord):
    if file_record["source"] == "uploadcare":
        _prefix, uc_id = file_record["sk"].split("_")
        return f"https://ucarecdn.com/{uc_id}/"
    return ""


def _compute_filename_sort_key(filename: str, upload_date: str):
    return f"{filename.lower()}_{upload_date}"


class FileDoesNotExistError(Exception):
    def __init__(self, file_id: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.file_id = file_id


def _make_pkey(principal_id: str) -> DynamoKey:
    return {"name": "pid", "value": principal_id}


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


def _make_upload_status_skey_value(file_id: str) -> str:
    return f"{file_id}_status"


def _make_upload_status_skey(file_id: str) -> DynamoKey:
    return {"name": "sk", "value": _make_upload_status_skey_value(file_id)}
