# pyright: reportUnknownMemberType=false

from decimal import Decimal
from unittest.mock import MagicMock

import pytest

from shared.aws.dynamo import DynamoAdapter
from shared.flags import FlagAccessor, UserFlag


@pytest.fixture
def mock_dynamo_adapter() -> MagicMock:
    return MagicMock(spec=DynamoAdapter)


@pytest.fixture
def flag_accessor(mock_dynamo_adapter: DynamoAdapter) -> FlagAccessor:
    return FlagAccessor(mock_dynamo_adapter)


def test_get_flags_empty(
    flag_accessor: FlagAccessor, mock_dynamo_adapter: MagicMock
) -> None:
    mock_dynamo_adapter.read.return_value = None
    entity_id = "test_entity"

    flags = flag_accessor.get_flags(entity_id)

    assert flags == UserFlag(0)

    mock_dynamo_adapter.read.assert_called_once_with(
        partition_key={"name": "entity_id", "value": entity_id},
        sort_key={"name": "sk", "value": "flags"},
        consistent=False,
    )


def test_get_flags_existing(
    flag_accessor: FlagAccessor, mock_dynamo_adapter: MagicMock
) -> None:
    entity_id = "test_entity"
    mock_dynamo_adapter.read.return_value = {
        "entity_id": entity_id,
        "sk": "flags",
        "data": Decimal(1),
    }

    flags = flag_accessor.get_flags(entity_id)

    assert flags == UserFlag.ONBOARDING

    mock_dynamo_adapter.read.assert_called_once_with(
        partition_key={"name": "entity_id", "value": entity_id},
        sort_key={"name": "sk", "value": "flags"},
        consistent=False,
    )


def test_set_flags(flag_accessor: FlagAccessor, mock_dynamo_adapter: MagicMock) -> None:
    entity_id = "test_entity"
    mock_dynamo_adapter.read.return_value = {
        "entity_id": entity_id,
        "sk": "flags",
        "data": Decimal(0),
    }

    new_flags = flag_accessor.set_flags(entity_id, set_flags=UserFlag.ONBOARDING)

    assert new_flags == UserFlag.ONBOARDING

    mock_dynamo_adapter.update.assert_called_once_with(
        partition_key={"name": "entity_id", "value": entity_id},
        sort_key={"name": "sk", "value": "flags"},
        merge_maps=False,
        values_to_update={"data": 1},
        strict_update=False,
    )


def test_unset_flags(
    flag_accessor: FlagAccessor, mock_dynamo_adapter: MagicMock
) -> None:
    entity_id = "test_entity"
    mock_dynamo_adapter.read.return_value = {
        "entity_id": entity_id,
        "sk": "flags",
        "data": Decimal(1),
    }

    new_flags = flag_accessor.set_flags(entity_id, unset_flags=UserFlag.ONBOARDING)

    assert new_flags == UserFlag(0)

    mock_dynamo_adapter.update.assert_called_once_with(
        partition_key={"name": "entity_id", "value": entity_id},
        sort_key={"name": "sk", "value": "flags"},
        merge_maps=False,
        values_to_update={"data": 0},
        strict_update=False,
    )


def test_update_user_flags(
    flag_accessor: FlagAccessor, mock_dynamo_adapter: MagicMock
) -> None:
    entity_id = "test_entity"
    mock_dynamo_adapter.read.return_value = {
        "entity_id": entity_id,
        "sk": "flags",
        "data": Decimal(0),
    }

    with flag_accessor.update_user_flags(entity_id) as user_flags:
        user_flags.flags |= UserFlag.ONBOARDING

    mock_dynamo_adapter.update.assert_called_once_with(
        partition_key={"name": "entity_id", "value": entity_id},
        sort_key={"name": "sk", "value": "flags"},
        merge_maps=False,
        values_to_update={"data": 1},
        strict_update=False,
    )
