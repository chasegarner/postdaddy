from decimal import Decimal
from typing import Final, Literal, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter, DynamoKey
from shared.error import InvalidInputError

_SortOrder = Literal["popularity", "alphabetically"]


class _TagsRecord(TypedDict):
    pid: ReadOnly[str]
    sk: ReadOnly[str]
    data: ReadOnly[dict[str, int | Decimal]]


_PARTITION_KEY_NAME: Final = "pid"
_SORT_KEY_NAME: Final = "sk"

_MAXIMUM_TAG_NAME_LENGTH: Final = 32


class TagManager:
    def __init__(self, table_adapter: DynamoAdapter):
        self._table_adapter = table_adapter

    def get_tags_list(
        self, principal_id: str, sort_order: _SortOrder = "popularity"
    ) -> list[str]:
        tags = self._get_tags(principal_id)
        if tags is None:
            return []

        if sort_order == "popularity":
            tag_data = tags["data"]
            return sorted(tag_data, key=lambda k: tag_data[k], reverse=True)

        return sorted(_build_user_facing_tags(tags))

    def get_tags_set(self, principal_id: str) -> frozenset[str]:
        tags = self._get_tags(principal_id)
        if tags is None:
            return frozenset()
        return _build_user_facing_tags(tags)

    def _get_tags(self, principal_id: str):
        result = self._table_adapter.read(_make_pkey(principal_id), _make_sk())
        return cast(_TagsRecord | None, result)

    def get_number_of_tags(self, principal_id: str):
        return len(self.get_tags_set(principal_id))

    def increment_tags(self, principal_id: str, tag_values: frozenset[str]):
        # Increment and decrementing tags perform no limit and validation checks because these
        # are performed when they are added to a file.
        tags_to_increment: list[str] = []

        for raw_tag_value in tag_values:
            tag_value = normalize_tag_value(raw_tag_value)
            tags_to_increment.append(f"data.{tag_value}")

        self._table_adapter.write_strict(
            _make_pkey(principal_id),
            _make_sk(),
            {
                "data": {},
            },
        )

        if tags_to_increment:
            self._table_adapter.increment_many(
                _make_pkey(principal_id), _make_sk(), tags_to_increment
            )

    def decrement_tags(self, principal_id: str, tag_values: frozenset[str]):
        tags = self._get_tags(principal_id)
        if tags is None:
            return

        tags_to_delete: list[str] = []
        tags_to_decrement: list[str] = []

        for raw_tag_value in tag_values:
            tag_value = normalize_tag_value(raw_tag_value)

            try:
                existing_tag_count = tags["data"][tag_value]
            except KeyError:
                return

            new_tag_item_count = int(existing_tag_count) - 1

            if new_tag_item_count <= 0:
                tags_to_delete.append(tag_value)
            else:
                tags_to_decrement.append(f"data.{tag_value}")

        if tags_to_delete:
            self._table_adapter.remove_keys(
                _make_pkey(principal_id), _make_sk(), "data", tags_to_delete
            )

        if tags_to_decrement:
            self._table_adapter.decrement_many(
                _make_pkey(principal_id), _make_sk(), tags_to_decrement
            )


def validate_tag_value(tag_name: str):
    if tag_name.strip() == "":
        error_message = "Tag name cannot be empty"
        raise InvalidInputError(error_message)
    if len(tag_name) > _MAXIMUM_TAG_NAME_LENGTH:
        error_message = (
            f"Tag name cannot be more than {_MAXIMUM_TAG_NAME_LENGTH} characters long"
        )
        raise InvalidInputError(error_message)
    if any(c.isspace() for c in tag_name):
        error_message = "Tag name cannot contain whitespace"
        raise InvalidInputError(error_message)


def normalize_tag_value(tag_value: str):
    return tag_value.lower().strip()[:_MAXIMUM_TAG_NAME_LENGTH]


def _build_user_facing_tags(tags: _TagsRecord):
    return frozenset(tags["data"].keys())


def _make_pkey(principal_id: str) -> DynamoKey:
    return {"name": _PARTITION_KEY_NAME, "value": principal_id}


def _make_sk() -> DynamoKey:
    return {"name": _SORT_KEY_NAME, "value": _make_sk_string()}


def _make_sk_string():
    return "tags"
