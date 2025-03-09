from contextlib import contextmanager
from dataclasses import dataclass
from decimal import Decimal
from enum import IntFlag, auto
from typing import Final, Literal, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter, DynamoKey


class _FlagRecord(TypedDict):
    entity_id: ReadOnly[str]
    sk: ReadOnly[Literal["flags"]]
    data: ReadOnly[int | Decimal]


class UserFlag(IntFlag):
    ONBOARDING = auto()


@dataclass  # Whitelisted
class _Flags:
    flags: UserFlag


_DEFAULT_FLAGS: Final = 0

_PARTITION_KEY_NAME: Final = "entity_id"
_SORT_KEY_NAME: Final = "sk"
_SORT_KEY_VALUE: Final = "flags"


class FlagAccessor:
    def __init__(self, flags_table_adapter: DynamoAdapter):
        self._adapter = flags_table_adapter

    def get_flags(self, entity_id: str):
        flag_record = self._get_flag_record(entity_id)
        if not flag_record:
            return UserFlag(_DEFAULT_FLAGS)
        return UserFlag(int(flag_record["data"]))

    def set_flags(
        self,
        entity_id: str,
        *,
        set_flags: UserFlag | None = None,
        unset_flags: UserFlag | None = None,
    ):
        current_flags = self.get_flags(entity_id)
        new_flags = current_flags
        if set_flags:
            new_flags = new_flags | set_flags
        if unset_flags:
            new_flags = new_flags & ~unset_flags
        self._write_flag_record(entity_id, new_flags)
        return new_flags

    @contextmanager
    def update_user_flags(self, entity_id: str):
        current_flags = self.get_flags(entity_id)
        wrapper = _Flags(current_flags)
        yield wrapper
        self._write_flag_record(entity_id, wrapper.flags)
        return wrapper.flags

    def _get_flag_record(self, entity_id: str):
        record = self._adapter.read(**_make_keys(entity_id), consistent=False)
        return cast(_FlagRecord | None, record)

    def _write_flag_record(self, entity_id: str, flags: UserFlag):
        self._adapter.update(
            **_make_keys(entity_id),
            merge_maps=False,
            values_to_update={"data": int(flags)},
            strict_update=False,
        )


def _make_keys(entity_id: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": _PARTITION_KEY_NAME, "value": entity_id},
        "sort_key": {"name": _SORT_KEY_NAME, "value": _SORT_KEY_VALUE},
    }
