from enum import Enum
from typing import Any, Optional, TypedDict, cast

from shared.deletion import run_delete_file_event
from shared.dynamo import DynamoAdapter, DynamoKey
from shared.error import PreconditionError
from shared.event_manager import EventManager
from shared.principal import Principal


class _ContentType(str, Enum):
    IMAGE = "image"
    GIF = "gif"
    VIDEO = "video"


class _Resolution(TypedDict):
    x: int
    y: int


class _PostRecord(TypedDict):
    date: str
    post_id: str


class _ContentRowKeys(TypedDict):
    pid: str
    sk: str
    sk2: str
    upload_date: str
    last_modified: str


class _ProjectedContentRow(_ContentRowKeys):
    filename: str
    uploaded_by: str
    type: _ContentType
    nsfw: bool
    transforms: str  # TODO
    size: int
    resolution: _Resolution
    last_posted: str
    tags: set[str]


class _ContentRow(_ProjectedContentRow):
    comment: str
    posted_to: dict[str, _PostRecord]
    scheduled_to: dict[str, _PostRecord]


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

        if new_filename := fields.get("filename"):
            update_payload["filename"] = new_filename
            update_payload["sk2"] = _compute_filename_sort_key(
                new_filename, file["upload_date"]
            )

        if new_nsfw := fields.get("nsfw"):
            update_payload["nsfw"] = new_nsfw

        # TODO: New transforms

        if new_comment := fields.get("comment"):
            update_payload["comment"] = new_comment

        if new_tags := fields.get("tags"):
            update_payload["tags"] = set(new_tags)

        self._table_adapter.update(
            _make_pkey(principal),
            _make_skey(file_id),
            update_payload,
            strict_update=True,
        )

        return self.get_file_info(principal, file_id)

    def delete_file(self, principal: Principal, file_id: str):
        if not self._event_manager:
            raise PreconditionError(
                "Unable to delete file; not connected to events system"
            )
        # if pending_posts:
        #    raise Error
        file = self._get_raw_file(principal, file_id)
        if not file:
            return
        self._table_adapter.delete(_make_pkey(principal), _make_skey(file_id))
        run_delete_file_event(principal, self._event_manager, file_id)

    def get_file_info(self, principal: Principal, file_id: str):
        raw_file = self._get_raw_file(principal, file_id)
        if not raw_file:
            return None
        return _make_user_visible_file(raw_file)

    def _get_raw_file(self, principal: Principal, file_id: str):
        raw_file = self._table_adapter.read(_make_pkey(principal), _make_skey(file_id))
        return cast(Optional[_ContentRow], raw_file)

    def get_files(self):
        pass

    def get_pending_posts_for_content(self, principal: Principal, file_id: str):
        pass


def _make_user_visible_file(file_record: _ContentRow) -> FileRecord:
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
