from collections.abc import Collection, Generator
import re
from typing import Any, TypedDict, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.error import InvalidInputError
from shared.util import make_short_uuid


class _RawTag(TypedDict):
    pid: str
    sk: str
    sk2: str
    tag_name: str
    hex_color: str
    file_count: int


class Tag(TypedDict):
    id: str
    name: str
    color: str
    file_count: int


class TagUpdate(TypedDict):
    pass


_PARTITION_KEY_NAME = "pid"
_SORT_KEY_NAME = "sk"
_HEX_COLOR_RE = re.compile(r"#[0-9A-Fa-f]{6}")


class TagManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._table_adapter = table_adapter

    def create_tag(self, principal_id: str, text_value: str, hex_color: str):
        if self._get_tag_count(principal_id) >= 100:
            raise TagLimitExceededError("Cannot have over 100 tags")
        _validate_tag_value(text_value)
        _validate_tag_color(hex_color)
        tag_id = make_short_uuid()
        new_tag: _RawTag = {
            _PARTITION_KEY_NAME: principal_id,
            _SORT_KEY_NAME: _make_sk_string(tag_id),
            "sk2": _make_sk2_string(text_value, tag_id),
            "tag_name": text_value,
            "hex_color": hex_color,
            "file_count": 0,
        }
        self._table_adapter.write(new_tag)
        return _build_user_facing_tag(new_tag)

    def _get_tag_count(self, principal_id: str):
        return len(list(self._get_tags(principal_id)))

    def update_tag(
        self,
        principal_id: str,
        tag_id: str,
        text_value: str | None,
        hex_color: str | None,
    ):
        existing_tag = self._get_tag(principal_id, tag_id)
        if not existing_tag:
            return
        update_args: dict[str, str] = {}
        if text_value:
            _validate_tag_value(text_value)
            update_args["tag_name"] = text_value
        if hex_color:
            _validate_tag_color(hex_color)
            update_args["hex_color"] = hex_color
        self._table_adapter.update(
            _make_pkey(principal_id), _make_sk(tag_id), update_args
        )

    def get_tag(self, principal_id: str, tag_id: str):
        raw_tag = self._get_tag(principal_id, tag_id)
        if raw_tag is None:
            return None
        return _build_user_facing_tag(raw_tag)

    def _get_tag(self, principal_id: str, tag_id: str):
        tag = self._table_adapter.read(
            _make_pkey(principal_id),
            _make_sk(tag_id),
        )
        return cast(_RawTag | None, tag)

    def get_tags(self, principal_id: str):
        tags = self._get_tags(principal_id)
        return [_build_user_facing_tag(tag) for tag in tags]

    def _get_tags(self, principal_id: str):
        args = QueryArgsBuilder(_make_pkey(principal_id)).begins_with(
            _SORT_KEY_NAME, "tag_"
        )
        return cast(Generator[_RawTag, None, None], self._table_adapter.query_all(args))

    def get_specified_tags(self, principal_id: str, tag_ids: Collection[str]):
        raw_tags = self._table_adapter.batch_read(
            [
                {
                    _PARTITION_KEY_NAME: principal_id,
                    _SORT_KEY_NAME: _make_sk_string(tag_id),
                }
                for tag_id in tag_ids
            ]
        )
        raw_tags = cast(list[_RawTag], raw_tags)
        return [_build_user_facing_tag(tag) for tag in raw_tags]

    def delete_tag(self, principal_id: str, tag_id: str):
        existing_tag = self._get_tag(principal_id, tag_id)
        if not existing_tag:
            return
        reference_count = existing_tag["file_count"]
        if reference_count > 0:
            raise InvalidInputError(
                f"Cannot delete tag; still being used by {reference_count} file(s)"
            )
        self._table_adapter.delete(_make_pkey(principal_id), _make_sk(tag_id))

    def increment_tag_count(self, principal_id: str, tag_id: str):
        self._table_adapter.increment(
            _make_pkey(principal_id),
            _make_sk(tag_id),
            "file_count",
        )

    def decrement_tag_count(self, principal_id: str, tag_id: str):
        self._table_adapter.decrement(
            _make_pkey(principal_id),
            _make_sk(tag_id),
            "file_count",
        )

    def verify_tags_exist(self, principal_id: str, tag_ids: Collection[str]):
        retrieved_tags = self.get_specified_tags(principal_id, tag_ids)
        return len(retrieved_tags) == len(tag_ids)


def _validate_tag_value(tag_name: str):
    if tag_name.strip() == "":
        raise InvalidInputError("Tag name cannot be empty")
    if len(tag_name) > 50:
        raise InvalidInputError("Tag name cannot be more than 50 characters long")


def _validate_tag_color(hex_color: str):
    if not _HEX_COLOR_RE.match(hex_color):
        raise InvalidInputError("Invalid hex color value")


def _build_user_facing_tag(tag: _RawTag) -> Tag:
    _prefix, tag_id = tag[_SORT_KEY_NAME].split("_")
    return {
        "id": tag_id,
        "name": tag["tag_name"],
        "color": tag["hex_color"],
        "file_count": tag["file_count"],
    }


def _make_pkey(principal_id: str) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": principal_id}


def _make_sk(tag_id: str) -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_sk_string(tag_id)}


def _make_sk_string(tag_id: str):
    return f"tag_{tag_id}"


def _make_sk2_string(tag_name: str, tag_id: str):
    return f"tag_{tag_name.lower()}_{tag_id}"


class TagLimitExceededError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
