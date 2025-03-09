from collections.abc import Callable, Iterable, Mapping
from decimal import Decimal
import functools
import logging
import time
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from shared.aws.dynamo import (
    ConditionError,
    DynamoAdapter,
    DynamoKey,
    QueryArgsBuilder,
    QueryOpArgs,
    TransactionError,
)
from shared.aws.dynamo_expression import (
    AndExpression,
    BeginsWithFunctionExpression,
    ContainsFunctionExpression,
    EqExpression,
    Expression,
    InExpression,
    OrExpression,
)
from shared.content.tags import TagManager, normalize_tag_value, validate_tag_value
from shared.date import get_iso_time_string
from shared.error import InvalidInputError, PreconditionError
from shared.event_manager import EventManager
from shared.util import chain_functions

_PARTITION_KEY_NAME: Final = "pid"
_SORT_KEY_NAME: Final = "sk"
_ONE_HUNDRED_MEGABYTES_IN_BYTES: Final = int(1e8)

logger: Final = logging.getLogger(__name__)


ContentType = Literal["image", "animation", "video", "audio", "other"]
ContentSource = Literal["uploadcare"]


ContentClassification = Literal["sfw", "nsfw", "adult"]


class _Resolution(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    x: int
    y: int


class _ImageProperties(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    resolution: _Resolution
    transforms: str | None  # TODO (PD-6)


class _VideoProperties(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    resolution: _Resolution
    duration: int | Decimal
    codec: str
    transforms: str | None  # TODO (PD-6)


class _ContentRowKeys(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    sk2: ReadOnly[str]
    upload_date: ReadOnly[str]
    last_modified: ReadOnly[str]


class _BaseRawFileRecord(_ContentRowKeys):
    v: ReadOnly[Literal["v1"]]
    filename: ReadOnly[str]
    mime: ReadOnly[str]
    classification: ReadOnly[ContentClassification]
    last_posted: ReadOnly[str | None]
    times_posted: ReadOnly[int]
    size: ReadOnly[int]
    uploaded_by: ReadOnly[str]
    source: ReadOnly[ContentSource]
    comment: ReadOnly[str]
    tags: NotRequired[set[str]]  # Whitelisted


class _AnimationImageRawFileRecord(_BaseRawFileRecord):
    image: ReadOnly[_ImageProperties]
    type: ReadOnly[Literal["animation"]]


class _ImageRawFileRecord(_BaseRawFileRecord):
    image: ReadOnly[_ImageProperties]
    type: ReadOnly[Literal["image"]]


class _VideoRawFileRecord(_BaseRawFileRecord):
    video: ReadOnly[_VideoProperties]
    type: ReadOnly[Literal["video"]]


class _AudioRawFileRecord(_BaseRawFileRecord):
    type: ReadOnly[Literal["audio"]]


class _OtherRawFileRecord(_BaseRawFileRecord):
    type: ReadOnly[Literal["other"]]


RawFileRecord = (
    _ImageRawFileRecord
    | _AnimationImageRawFileRecord
    | _VideoRawFileRecord
    | _AudioRawFileRecord
    | _OtherRawFileRecord
)


class _FileRecordBase(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    id: str
    upload_date: str
    last_modified: str
    filename: str
    classification: ContentClassification
    url: str
    original_url: str
    preview_url: str
    size: int
    last_posted: str | None
    tags: list[str]
    comment: str
    mime: str


class _ImageFileRecord(_FileRecordBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    type: Literal["image"]
    image: _ImageProperties


class _AnimatedImageFileRecord(_FileRecordBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    type: Literal["animation"]
    image: _ImageProperties


class _VideoFileRecord(_FileRecordBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    type: Literal["video"]
    video: _VideoProperties


class _AudioFileRecord(_FileRecordBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    type: Literal["audio"]


class _OtherFileRecord(_FileRecordBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    type: Literal["other"]


FileRecord = (
    _ImageFileRecord
    | _AnimatedImageFileRecord
    | _VideoFileRecord
    | _AudioFileRecord
    | _OtherFileRecord
)


class UniqueFilenameRow(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    file_id: ReadOnly[str]


class Files(TypedDict):
    files: ReadOnly[list[FileRecord]]
    next_args: ReadOnly[QueryOpArgs | None]


class NewFileAttributesBase(TypedDict):
    uploaded_by: ReadOnly[str]
    upload_date: ReadOnly[str]
    filename: ReadOnly[str]
    mime: ReadOnly[str]
    classification: ReadOnly[ContentClassification]
    size: ReadOnly[int]
    tags: ReadOnly[list[str]]
    comment: ReadOnly[str]
    source: ReadOnly[ContentSource]


class _ImageFileAttributes(NewFileAttributesBase):
    type: ReadOnly[Literal["image"]]
    image: ReadOnly[_ImageProperties]


class _AnimatedImageFileAttributes(NewFileAttributesBase):
    type: ReadOnly[Literal["animation"]]
    image: ReadOnly[_ImageProperties]


class _VideoFileAttributes(NewFileAttributesBase):
    type: ReadOnly[Literal["video"]]
    video: ReadOnly[_VideoProperties]


class _AudioFileAttributes(NewFileAttributesBase):
    type: ReadOnly[Literal["audio"]]


class _OtherFileAttributes(NewFileAttributesBase):
    type: ReadOnly[Literal["other"]]


NewFileAttributes = (
    _ImageFileAttributes
    | _AnimatedImageFileAttributes
    | _VideoFileAttributes
    | _AudioFileAttributes
    | _OtherFileAttributes
)


class _MutableFileFields(TypedDict, total=False):
    classification: ReadOnly[ContentClassification]
    transforms: ReadOnly[str | None]  # TODO (PD-6)
    comment: ReadOnly[str]


FileSortBy = Literal["name", "upload_date", "last_posted"]
UploadStatusCode = Literal[
    "success",
    "bad_user",
    "bad_token",
    "bad_type",
    "disallowed_mime",
    "infected",
    "not_available",
    "bad_metadata",
    "quota_exceeded",
    "invalid_filename",
    "filename_taken",
    "max_duration_exceeded",
    "max_image_size_exceeded",
    "max_gif_size_exceeded",
    "max_video_size_exceeded",
]


class UploadStatusRow(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[Literal["upload_status"]]
    code: ReadOnly[UploadStatusCode]
    ttl: ReadOnly[int]
    # This is not "filename" because that triggers the table watcher service event
    original_filename: ReadOnly[str]


# class FileSortBy(StrEnum):
#     NAME = "name"
#     UPLOAD_DATE = "upload_date"
#     LAST_POSTED = "last_posted"


class _IndexInfo(TypedDict):
    name: ReadOnly[str]
    sk_name: ReadOnly[str]


_SORT_TO_INDEX_NAME: dict[FileSortBy, _IndexInfo] = {
    "name": {"name": "ByFilename", "sk_name": "sk2"},
    "upload_date": {"name": "ByUploadDate", "sk_name": "upload_date"},
    "last_posted": {"name": "ByLastPostedDate", "sk_name": "last_posted"},
}
_INDEX_NAME_TO_SORT_KEY: dict[str | None, str | None] = {
    None: None,
    "ByFilename": "sk2",
    "ByUploadDate": "upload_date",
    "ByLastPostedDate": "last_posted",
}
_MAXIMUM_COMMENT_CHARACTERS: Final = 255
_MAXIMUM_FILENAME_LENGTH: Final = 255
_MAXIMUM_TAGS_PER_FILE: Final = 20
_MAXIMUM_TAGS_PER_PRINCIPAL: Final = 1000


class ContentFilters(TypedDict):
    filename_starts_with: ReadOnly[str | None]
    classifications: ReadOnly[list[ContentClassification] | None]
    tags: ReadOnly[list[str] | None]
    mime_types: ReadOnly[list[str] | None]
    types: ReadOnly[list[ContentType] | None]
    # TODO: Future filters
    # uploaded_date_range: ReadOnly[list[str]]
    # last_posted_range: ReadOnly[list[str]]
    # posted_to: ReadOnly[list[str]]


MetadataFilter = Callable[[Mapping[Any, Any] | None], bool]
MetadataFilters = Mapping[str, MetadataFilter]


class ContentFilesystem:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        tag_manager: TagManager,
        event_manager: EventManager | None,
    ):
        self._table_adapter = table_adapter
        self._tag_manager = tag_manager
        self._event_manager = event_manager

    def add_file(
        self, principal_id: str, file_id: str, file_attributes: NewFileAttributes
    ):
        try:
            self._attempt_add_file(
                principal_id, file_id, file_attributes["filename"], file_attributes
            )
        except FilenameInUseError as e:
            date_suffix = f"_{get_iso_time_string()}"
            new_filename = (
                file_attributes["filename"][
                    : (_MAXIMUM_FILENAME_LENGTH - len(date_suffix))
                ]
                + date_suffix
            )
            try:
                self._attempt_add_file(
                    principal_id, file_id, new_filename, file_attributes
                )
            except FilenameInUseError:
                raise e

    def _attempt_add_file(
        self,
        principal_id: str,
        file_id: str,
        filename: str,
        file_attributes: NewFileAttributes,
    ):
        filename = _validate_filename(filename)
        base_record: _BaseRawFileRecord = {
            _PARTITION_KEY_NAME: principal_id,
            _SORT_KEY_NAME: _make_skey_value(file_id),
            "sk2": _compute_filename_sort_key(filename, file_attributes["upload_date"]),
            "v": "v1",
            "upload_date": file_attributes["upload_date"],
            "last_modified": file_attributes["upload_date"],
            "filename": filename,
            "classification": file_attributes["classification"],
            "last_posted": "never",
            "times_posted": 0,
            "uploaded_by": file_attributes["uploaded_by"],
            "comment": file_attributes["comment"].strip()[:_MAXIMUM_COMMENT_CHARACTERS],
            "size": file_attributes["size"],
            "mime": file_attributes["mime"],
            "source": file_attributes["source"],
        }

        if file_attributes["tags"]:
            base_record["tags"] = {
                tag for tag in file_attributes["tags"] if _is_tag_allowed(tag)
            }

        if file_attributes["type"] == "image":
            record: RawFileRecord = {
                **base_record,
                "type": "image",
                "image": file_attributes["image"],
            }
        elif file_attributes["type"] == "animation":
            record: RawFileRecord = {
                **base_record,
                "type": "animation",
                "image": file_attributes["image"],
            }
        elif file_attributes["type"] == "video":
            record: RawFileRecord = {
                **base_record,
                "type": "video",
                "video": file_attributes["video"],
            }
        elif file_attributes["type"] == "audio":
            record: RawFileRecord = {**base_record, "type": "audio"}
        else:
            record: RawFileRecord = {**base_record, "type": "other"}

        unique_filename_record: UniqueFilenameRow = {
            _PARTITION_KEY_NAME: principal_id,
            _SORT_KEY_NAME: _make_unique_filename_skey_value(record["filename"]),
            "file_id": file_id,
        }

        try:
            self._table_adapter.transact(
                put=[
                    (_PARTITION_KEY_NAME, record),
                    (_PARTITION_KEY_NAME, unique_filename_record),
                ]
            )
        except TransactionError:
            raise FilenameInUseError(record["filename"])

    def record_file_upload_status(
        self, file_id: str, filename: str, code: UploadStatusCode
    ):
        upload_status_row: UploadStatusRow = {
            _PARTITION_KEY_NAME: f"file_{file_id}",
            _SORT_KEY_NAME: "upload_status",
            "code": code,
            "original_filename": filename,
            "ttl": int(time.time()) + (60 * 5),
        }
        self._table_adapter.write(upload_status_row)

    def get_upload_status_codes(self, principal_id: str, file_ids: list[str]):
        results = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: f"file_{file_id}",
                    _SORT_KEY_NAME: "upload_status",
                }
                for file_id in frozenset(file_ids)
            ]
        )
        results = cast(list[UploadStatusRow], results)

        errors_map: dict[str, Any] = {}
        files_to_query: set[str] = set()

        for result in results:
            file_id = result[_PARTITION_KEY_NAME].removeprefix("file_")
            if result["code"] != "success":
                errors_map[file_id] = {
                    "type": "error",
                    "id": file_id,
                    "code": result["code"],
                    "filename": result["original_filename"],
                }
            else:
                files_to_query.add(file_id)

        successful_files = self.bulk_get_files(principal_id, list(files_to_query))

        for file_id in file_ids:
            if file_id not in errors_map and file_id not in files_to_query:
                errors_map[file_id] = None

        return successful_files + list(errors_map.values())

    def update_file(self, principal_id: str, file_id: str, fields: _MutableFileFields):
        update_payload: dict[str, Any] = {}

        file = self._get_raw_file(principal_id, file_id)

        if not file:
            raise FileDoesNotExistError(file_id)

        if (new_classification := fields.get("classification")) is not None:
            update_payload["classification"] = new_classification

        # TODO (PD-6): New transforms

        if (new_comment := fields.get("comment")) is not None:
            update_payload["comment"] = new_comment.strip()[
                :_MAXIMUM_COMMENT_CHARACTERS
            ]

        # If there are no updates to the file, just return the original file
        if not update_payload:
            return self._make_user_visible_files(principal_id, [file])[0]

        update_payload["last_modified"] = get_iso_time_string()

        try:
            self._table_adapter.update(
                _make_pkey(principal_id),
                _make_skey(file_id),
                update_payload,
                strict_update=True,
            )
        except ConditionError:
            raise FileDoesNotExistError(file_id)

        file_info = self.get_file_info(principal_id, file_id)

        # TODO (UC migration): This is a design flaw
        if file_info is None:
            raise FileDoesNotExistError(file_id)

        return file_info

    def update_filename(self, principal_id: str, file_id: str, new_filename: str):
        file = self._get_raw_file(principal_id, file_id)

        if not file:
            raise FileDoesNotExistError(file_id)

        update_payload: dict[str, Any] = {}

        new_filename = _validate_filename(new_filename)
        update_payload["filename"] = new_filename
        update_payload["sk2"] = _compute_filename_sort_key(
            new_filename, file["upload_date"]
        )

        unique_filename_record: UniqueFilenameRow = {
            _PARTITION_KEY_NAME: principal_id,
            _SORT_KEY_NAME: _make_unique_filename_skey_value(new_filename),
            "file_id": file_id,
        }

        try:
            self._table_adapter.transact(
                update=[
                    (
                        {
                            "partition_key": _make_pkey(principal_id),
                            "sort_key": _make_skey(file_id),
                        },
                        update_payload,
                    )
                ],
                delete=[
                    {
                        "partition_key": _make_pkey(principal_id),
                        "sort_key": _make_unique_filename_skey(file["filename"]),
                    }
                ],
                put=[(_PARTITION_KEY_NAME, unique_filename_record)],
            )
        except TransactionError:
            raise FilenameInUseError(new_filename)

        file_info = self.get_file_info(principal_id, file_id)

        # TODO: This is a design flaw
        if file_info is None:
            raise FileDoesNotExistError(file_id)

        return file_info

    def update_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
        updated_values: dict[str, Any],
    ):
        namespaced_metadata: dict[str, Any] = {}
        for key, value in updated_values.items():
            namespaced_metadata["md__" + key] = value

        self._table_adapter.update(
            _make_pkey(principal_id),
            _make_metadata_skey(file_id, metadata_key),
            namespaced_metadata,
        )

    def increment_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
        value_to_increment: str,
    ):
        self._table_adapter.increment(
            _make_pkey(principal_id),
            _make_metadata_skey(file_id, metadata_key),
            "md__" + value_to_increment,
        )

    def decrement_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
        value_to_decrement: str,
    ):
        self._table_adapter.decrement(
            _make_pkey(principal_id),
            _make_metadata_skey(file_id, metadata_key),
            "md__" + value_to_decrement,
        )

    def add_post_dependency(
        self, principal_id: str, file_id: str, post_id: str, dependency_type: str
    ):
        self._table_adapter.update_string_set(
            _make_pkey(principal_id),
            _make_dependencies_skey(file_id),
            dependency_type,
            {post_id},
            None,
        )

    def remove_post_dependency(
        self, principal_id: str, file_id: str, post_id: str, dependency_type: str
    ):
        if self.get_file_info(principal_id, file_id) is None:
            logger.warning(
                "Attempted to remove a post dependency from a non-existent file; principal: %s, file: %s; post: %s",
                principal_id,
                file_id,
                post_id,
            )
            return
        self._table_adapter.update_string_set(
            _make_pkey(principal_id),
            _make_dependencies_skey(file_id),
            dependency_type,
            None,
            {post_id},
        )

    def get_post_dependency_counts(self, principal_id: str, file_ids: list[str]):
        results = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_dependencies_skey_value(file_id),
                }
                for file_id in frozenset(file_ids)
            ]
        )
        results = cast(list[dict[str, Any]], results)

        all_counts: dict[str, int] = {file_id: 0 for file_id in file_ids}

        for deps_row in results:
            del deps_row[_PARTITION_KEY_NAME]
            file_id = deps_row[_SORT_KEY_NAME].removeprefix("dependencies_")
            del deps_row[_SORT_KEY_NAME]

            count = 0
            for raw_post_id_set in deps_row.values():
                # TODO (Immut): Why the fuck are we casting this
                post_id_set = cast(set[str], raw_post_id_set)
                count += len(post_id_set)

            all_counts[file_id] = count

        return all_counts

    def _resolve_initial_tags_for_file(
        self, principal_id: str, tags_to_add: frozenset[str]
    ):
        # TODO (Immut): This is kind of fucked, feels like there's a bug here
        if not tags_to_add:
            return None

        limited_tags = list(tags_to_add)[:_MAXIMUM_TAGS_PER_FILE]
        all_tags = set(
            self._tag_manager.get_tags_set(principal_id)
        )  # Whitelisted (temporarily, until a rewrite of the method)

        tags_to_apply: set[str] = set()

        # Note: It's possible to bypass the 1000 tag per principal limit if multiple upload sessions
        # occur at once.
        for tag_to_add in limited_tags:
            normalized_tag_to_add = normalize_tag_value(tag_to_add)

            try:
                validate_tag_value(normalized_tag_to_add)
            except InvalidInputError:
                continue

            if (
                normalized_tag_to_add in all_tags
                or len(all_tags) < _MAXIMUM_TAGS_PER_PRINCIPAL
            ):
                tags_to_apply.add(normalized_tag_to_add)
                all_tags.add(normalized_tag_to_add)

        return tags_to_apply if tags_to_apply else None

    def add_tag_to_file(self, principal_id: str, file_id: str, tag_to_add: str):
        file_to_update = self._get_raw_file(principal_id, file_id)

        if not file_to_update:
            raise FileDoesNotExistError(file_id)

        tag_to_add = normalize_tag_value(tag_to_add)

        try:
            validate_tag_value(tag_to_add)
        except InvalidInputError:
            raise InvalidTagValueError(tag_to_add)

        existing_file_tags = file_to_update.get("tags") or set()

        if tag_to_add in existing_file_tags:
            return tag_to_add

        if len(existing_file_tags) >= _MAXIMUM_TAGS_PER_FILE:
            raise TooManyTagsError(_MAXIMUM_TAGS_PER_FILE)

        all_tags = self._tag_manager.get_tags_set(principal_id)

        if tag_to_add in all_tags or len(all_tags) < _MAXIMUM_TAGS_PER_PRINCIPAL:
            self._table_adapter.update_string_set(
                _make_pkey(principal_id),
                _make_skey(file_id),
                "tags",
                {tag_to_add},
                None,
            )
        else:
            raise TagLimitExceededError(_MAXIMUM_TAGS_PER_PRINCIPAL)

        return tag_to_add

    def delete_tag_from_file(self, principal_id: str, file_id: str, tag_to_remove: str):
        file_to_update = self._get_raw_file(principal_id, file_id)

        if not file_to_update:
            raise FileDoesNotExistError(file_id)

        tag_to_remove = normalize_tag_value(tag_to_remove)

        self._table_adapter.update_string_set(
            _make_pkey(principal_id),
            _make_skey(file_id),
            "tags",
            None,
            {tag_to_remove},
        )

        return tag_to_remove

    def delete_files(self, principal_id: str, file_ids: list[str]):
        if not self._event_manager:
            error_message = "Unable to delete file; not connected to events system"
            raise PreconditionError(error_message)
        self._table_adapter.batch_delete(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_skey_value(file_id),
                }
                for file_id in file_ids
            ]
        )

    def delete_all_files(self, principal_id: str):
        while True:
            results = self.get_files(
                principal_id,
                sort_by="upload_date",
                ascending=True,
                filters={
                    "classifications": None,
                    "filename_starts_with": None,
                    "mime_types": None,
                    "tags": None,
                    "types": None,
                },
                metadata_filters={},
            )

            files = results["files"]
            self.delete_files(principal_id, [file["id"] for file in files])

            next_args = results["next_args"]
            if next_args is None:
                break

    def delete_all_file_data(self, principal_id: str, file_id: str, filename: str):
        self._table_adapter.delete(
            _make_pkey(principal_id), _make_unique_filename_skey(filename)
        )
        self._table_adapter.delete(
            _make_pkey(principal_id),
            _make_dependencies_skey(file_id),
        )
        self._delete_all_file_metadata(principal_id, file_id)

    def check_if_file_can_be_deleted(self):
        pass

    def delete_file_metadata(
        self,
        principal_id: str,
        file_id: str,
        metadata_key: str,
    ):
        self._table_adapter.delete(
            _make_pkey(principal_id), _make_metadata_skey(file_id, metadata_key)
        )

    def _delete_all_file_metadata(self, principal_id: str, file_id: str):
        args = QueryArgsBuilder(_make_pkey(principal_id)).begins_with(
            _SORT_KEY_NAME, f"md_{file_id}_"
        )
        self._table_adapter.query_batch_delete(args, _SORT_KEY_NAME)

    def get_file_info(self, principal_id: str, file_id: str):
        raw_file = self._get_raw_file(principal_id, file_id)
        if not raw_file:
            return None
        return self._make_user_visible_files(principal_id, [raw_file])[0]

    def _get_raw_file(self, principal_id: str, file_id: str):
        raw_file = self._table_adapter.read(
            _make_pkey(principal_id), _make_skey(file_id)
        )
        return cast(RawFileRecord | None, raw_file)

    def get_file_metadata(self, principal_id: str, file_id: str, metadata_key: str):
        raw_metadata = self._table_adapter.read(
            _make_pkey(principal_id), _make_metadata_skey(file_id, metadata_key)
        )

        metadata = cast(dict[str, Any] | None, raw_metadata)

        if not metadata:
            return None

        return _unnamespace_metadata(metadata)

    def batch_get_file_metadata(
        self,
        principal_id: str,
        file_ids: list[str],
        metadata_key: str,
        *,
        retain_keys: bool = False,
    ):
        metadata_items = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_metadata_skey_value(file_id, metadata_key),
                }
                for file_id in file_ids
            ]
        )
        return [
            _unnamespace_metadata(metadata, retain_keys=retain_keys)
            for metadata in metadata_items
        ]

    def get_publishing_url_and_type_for_file(self, record: FileRecord):
        return _get_publishing_url_and_type(record)

    def query_file_metadata(
        self, principal_id: str, file_id: str, metadata_key_prefix: str
    ):
        args = QueryArgsBuilder(_make_pkey(principal_id)).begins_with(
            _SORT_KEY_NAME, _make_metadata_skey_value(file_id, metadata_key_prefix)
        )
        results = self._table_adapter.query_all(args)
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
            _SORT_KEY_NAME,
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
        *,
        sort_by: FileSortBy,
        ascending: bool,
        filters: ContentFilters,
        metadata_filters: MetadataFilters | None = None,
    ):
        index_info = _SORT_TO_INDEX_NAME[sort_by]

        filter_contents: list[Expression] = []

        filename_starts_with = filters["filename_starts_with"]
        if filename_starts_with:
            filename_starts_with = f"file_{filename_starts_with}"
        else:
            filename_starts_with = "file_"

        if sort_by != "name":
            filter_contents.append(
                BeginsWithFunctionExpression("sk2", filename_starts_with.lower())
            )

        if (classification_values := filters["classifications"]) is not None:
            filter_contents.append(
                OrExpression(
                    [
                        EqExpression("classification", classification.lower())
                        for classification in classification_values
                    ]
                )
            )

        if (mime_types := filters["mime_types"]) is not None:
            filter_contents.append(
                InExpression("mime", [mime_type.lower() for mime_type in mime_types])
            )

        if (content_types := filters["types"]) is not None:
            filter_contents.append(
                InExpression(
                    "type", [content_type.lower() for content_type in content_types]
                )
            )

        if (tags := filters["tags"]) is not None:
            filter_contents.append(
                AndExpression([ContainsFunctionExpression("tags", tag) for tag in tags])
            )

        args_builder = QueryArgsBuilder(
            _make_pkey(principal_id),
            index_name=index_info["name"],
            ascending=ascending,
            filter=AndExpression(filter_contents) if filter_contents else None,
            limit=25,
        )

        if sort_by == "name":
            args = args_builder.begins_with(
                index_info["sk_name"], filename_starts_with.lower()
            )
        else:
            args = args_builder.all()

        return self._get_files_common(
            principal_id, args, index_info["sk_name"], metadata_filters
        )

    def get_files_subsequent(
        self,
        principal_id: str,
        query_args: QueryOpArgs,
        metadata_filters: MetadataFilters | None,
    ):
        query_owner = query_args["partition_key"]["value"]
        if query_owner != principal_id:
            logger.warning(
                "Security warning: Principal %s attempted to access a cursor belonging to principal %s; someone's probably meddling",
                principal_id,
                query_owner,
            )
            error_message = "Bad cursor"
            raise InvalidInputError(error_message)

        return self._get_files_common(
            principal_id,
            query_args,
            _INDEX_NAME_TO_SORT_KEY[query_args["index_name"]],
            metadata_filters,
        )

    def _get_files_common(
        self,
        principal_id: str,
        query_args: QueryOpArgs,
        index_sort_key_name: str | None,
        metadata_filters: MetadataFilters | None,
    ) -> Files:
        key_names = {_SORT_KEY_NAME}
        if index_sort_key_name is not None:
            key_names.add(index_sort_key_name)

        if metadata_filters:
            filter_functions = chain_functions(
                [
                    functools.partial(
                        self._filter_by_metadata,
                        principal_id,
                        metadata_key,
                        metadata_filter,
                    )
                    for metadata_key, metadata_filter in metadata_filters.items()
                ]
            )
        else:
            filter_functions = None

        items, next_query_args = self._table_adapter.query_paginated(
            query_args,
            query_args["limit"] or 25,
            key_names=key_names,
            filter_func=cast(Any, filter_functions),
        )
        results = cast(list[RawFileRecord], items)
        results = self._make_user_visible_files(principal_id, results)

        return {"files": results, "next_args": next_query_args}

    def _filter_by_metadata(
        self,
        principal_id: str,
        metadata_key: str,
        metadata_filter: MetadataFilter,
        files: list[RawFileRecord],
    ) -> list[RawFileRecord]:
        file_id_to_file = {_get_file_id(record): record for record in files}

        metadata = self.batch_get_file_metadata(
            principal_id,
            [_get_file_id(file) for file in files],
            metadata_key,
            retain_keys=True,
        )
        file_id_to_metadata: dict[str, dict[str, Any] | None] = {
            _get_file_id_from_metadata_key(metadata_item[_SORT_KEY_NAME]): metadata_item
            for metadata_item in metadata
        }

        files_with_no_metadata = list(
            frozenset(file_id_to_file.keys() - file_id_to_metadata.keys())
        )

        for file_id in files_with_no_metadata:
            file_id_to_metadata[file_id] = None

        return [
            file_id_to_file[file_id]
            for file_id, metadata_item in file_id_to_metadata.items()
            if metadata_filter(metadata_item)
        ]

    def bulk_get_files(self, principal_id: str, file_ids: list[str]):
        raw_results = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_skey_value(file_id),
                }
                for file_id in frozenset(file_ids)
            ]
        )
        raw_results = cast(list[RawFileRecord], raw_results)
        return self._make_user_visible_files(principal_id, raw_results)

    def get_pending_posts_for_content(self, principal_id: str, file_id: str):
        pass

    def mark_as_posted(self, principal_id: str, file_id: str, subreddit_name: str):
        # Increment "times_posted"
        # Add subreddit to "posted_to" set
        # Update "last_posted" time
        pass

    def _make_user_visible_files(
        self, principal_id: str, file_records: list[RawFileRecord]
    ):
        return [_make_user_visible_file(file_record) for file_record in file_records]

    def get_file_ids_from_filenames(
        self, principal_id: str, filenames: Iterable[str]
    ) -> dict[str, str | None]:
        filenames = {filename.lower() for filename in filenames}

        if not filenames:
            return {}

        results: dict[str, str | None] = {filename: None for filename in filenames}

        matches = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_unique_filename_skey_value(filename),
                }
                for filename in filenames
            ]
        )

        matches = cast(list[UniqueFilenameRow], matches)

        for match in matches:
            results[match["sk"].removeprefix("filename_")] = match["file_id"]

        return results


def _get_file_id(file_record: RawFileRecord):
    _file_prefix, file_id = file_record[_SORT_KEY_NAME].split("_", maxsplit=1)
    return file_id


def _get_file_id_from_metadata_key(key: str):
    _md_prefix, file_prefix, file_id, _md_key = key.split("_", maxsplit=3)
    return f"{file_prefix}_{file_id}"


def _make_user_visible_file(file_record: RawFileRecord) -> FileRecord:
    url_maker = _UploadcareFileGetter()
    file_id = _get_file_id(file_record)

    if tags := file_record.get("tags"):
        tags = sorted(tags)
    else:
        tags = []

    user_visible_file_base: _FileRecordBase = {
        "id": file_id,
        "upload_date": file_record["upload_date"],
        "last_modified": file_record["last_modified"],
        "filename": file_record["filename"],
        "classification": file_record["classification"],
        "url": url_maker.get_transformed_url(file_record),
        "original_url": url_maker.get_original_url(file_record),
        "preview_url": url_maker.get_preview_url(file_record),
        "size": file_record["size"],
        "last_posted": file_record["last_posted"],
        "tags": tags,
        "comment": file_record["comment"],
        "mime": file_record["mime"],
    }

    if file_record["type"] == "image":
        user_visible_file: FileRecord = {
            **user_visible_file_base,
            "type": "image",
            "image": file_record["image"],
        }
    elif file_record["type"] == "animation":
        user_visible_file: FileRecord = {
            **user_visible_file_base,
            "type": "animation",
            "image": file_record["image"],
        }
    elif file_record["type"] == "video":
        user_visible_file: FileRecord = {
            **user_visible_file_base,
            "type": "video",
            "video": file_record["video"],
        }
    elif file_record["type"] == "audio":
        user_visible_file: FileRecord = {
            **user_visible_file_base,
            "type": "audio",
        }
    else:
        user_visible_file: FileRecord = {**user_visible_file_base, "type": "other"}

    return user_visible_file


class _UploadcareFileGetter:
    def __init__(self):
        self._uc_getter = UploadcareUrlGetter()

    def get_original_url(self, file_record: RawFileRecord):
        file_id = self._get_file_id(file_record)
        return self._uc_getter.get_original_url(file_id)

    def get_transformed_url(self, file_record: RawFileRecord):
        file_id = self._get_file_id(file_record)
        if file_record["type"] == "image" or file_record["type"] == "animation":
            return self._uc_getter.get_transformed_url(
                file_id, file_record["image"]["transforms"]
            )
        elif file_record["type"] == "video":
            return self._uc_getter.get_transformed_url(
                file_id, file_record["video"]["transforms"]
            )
        return self._uc_getter.get_transformed_url(file_id, "")

    def get_preview_url(self, file_record: RawFileRecord):
        file_id = self._get_file_id(file_record)
        if file_record["type"] == "image" or file_record["type"] == "animation":
            return self._uc_getter.get_preview_url(
                file_id, file_record["image"]["transforms"], file_record["type"]
            )
        elif file_record["type"] == "video":
            return self._uc_getter.get_preview_url(
                file_id, file_record["video"]["transforms"], file_record["type"]
            )
        return self._uc_getter.get_preview_url(file_id, "", file_record["type"])

    def _get_file_id(self, file_record: RawFileRecord):
        _file_prefix, file_id = file_record[_SORT_KEY_NAME].split("_", maxsplit=1)
        return file_id


class UploadcareUrlGetter:
    def get_original_url(self, file_id: str):
        _prefix, uc_uuid = file_id.split("_", maxsplit=1)
        return f"https://ucarecdn.com/{uc_uuid}/"

    def get_transformed_url(self, file_id: str, transforms: str | None):
        if transforms:
            return self.get_original_url(file_id) + transforms
        return self.get_original_url(file_id)

    def get_preview_url(
        self, file_id: str, transforms: str | None, file_type: ContentType
    ):
        if file_type == "image":
            return (
                self.get_transformed_url(file_id, transforms)
                + "-/preview/-/quality/smart_retina/-/format/auto/"
            )
        elif file_type == "animation":
            return (
                self.get_transformed_url(file_id, transforms)
                + "gif2video/-/format/mp4/-/quality/normal/-/preview/500x300/"
            )
        return self.get_transformed_url(file_id, transforms)


def _get_publishing_url_and_type(
    file_record: FileRecord,
) -> tuple[str, Literal["animation", "audio", "video", "image", "other"]]:
    base_url = file_record["url"]
    match file_record["type"]:
        case "video":
            return base_url, "video"
        case "animation":
            if (
                file_record["mime"] == "image/gif"
                and file_record["size"] <= _ONE_HUNDRED_MEGABYTES_IN_BYTES
            ):
                return base_url, "animation"
            else:
                return base_url + "gif2video/-/format/mp4/-/quality/best/", "video"
        case "image":
            match file_record["mime"]:
                case "image/heic" | "image/heif" | "image/avif":
                    return base_url + "-/quality/smart_retina/-/format/jpeg/", "image"
                case "image/bmp" | "image/tiff":
                    return base_url + "-/format/png/", "image"
                case "image/webp":
                    return base_url + "-/format/preserve/", "image"
                case _:
                    return base_url, "image"
        case _:
            return base_url, file_record["type"]


def _compute_filename_sort_key(filename: str, upload_date: str):
    return f"file_{filename.lower()}_{upload_date}"


class FileDoesNotExistError(Exception):
    def __init__(self, file_id: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.file_id = file_id


def _make_pkey(principal_id: str) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": principal_id}


def _make_skey(file_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_skey_value(file_id)}


def _make_skey_value(file_id: str) -> str:
    return f"file_{file_id}"


def _make_dependencies_skey(file_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_dependencies_skey_value(file_id)}


def _make_dependencies_skey_value(file_id: str) -> str:
    return f"dependencies_{file_id}"


def _make_metadata_skey(file_id: str, metadata_key: str) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _make_metadata_skey_value(file_id, metadata_key),
    }


def _make_metadata_skey_value(file_id: str, metadata_key: str) -> str:
    return f"md_{file_id}_{metadata_key.lower()}"


def _make_unique_filename_skey(filename: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_unique_filename_skey_value(filename)}


def _make_unique_filename_skey_value(filename: str) -> str:
    return f"filename_{filename.lower()}"


def _unnamespace_metadata(metadata: dict[str, Any], *, retain_keys: bool = False):
    unnamespaced_data = {
        key[4:]: value
        for key, value in metadata.items()
        if key not in {_PARTITION_KEY_NAME, _SORT_KEY_NAME}
    }
    if retain_keys:
        unnamespaced_data[_PARTITION_KEY_NAME] = metadata[_PARTITION_KEY_NAME]
        unnamespaced_data[_SORT_KEY_NAME] = metadata[_SORT_KEY_NAME]
    return unnamespaced_data


_INVALID_FILENAME_CHARACTERS: Final = frozenset("/\\")


def _validate_filename(input_filename: str):
    if invalids := frozenset(input_filename).intersection(_INVALID_FILENAME_CHARACTERS):
        raise InvalidInputError(
            "Filename cannot contain any of the following characters: "
            + " ".join(invalids)
        )

    return input_filename.strip()[:_MAXIMUM_FILENAME_LENGTH]


def _is_tag_allowed(tag_name: str):
    try:
        validate_tag_value(tag_name)
    except InvalidInputError:
        return False
    return True


class TooManyTagsError(Exception):
    def __init__(self, limit: int, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.limit = limit


class TagLimitExceededError(Exception):
    def __init__(self, limit: int, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.limit = limit


class InvalidTagValueError(Exception):
    def __init__(self, tag_value: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.tag_value = tag_value


class FilenameInUseError(Exception):
    def __init__(self, filename: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.filename = filename
