# pyright: reportUnknownMemberType=false

from typing import Any, cast
from unittest.mock import MagicMock

import pytest

from shared.aws.dynamo import DynamoAdapter
from shared.post_model import LifecycleStatus
from shared.principal import SimplePrincipal
from shared.reddit.filter_tracker import CategoryFilterTracker


@pytest.fixture
def principal():
    return SimplePrincipal("entity_id", "context_id")


@pytest.fixture
def category_name():
    return "TestCategory"


@pytest.fixture
def dynamo_adapter():
    return MagicMock(spec=DynamoAdapter)


@pytest.fixture
def category_filter_tracker(dynamo_adapter: DynamoAdapter):
    return CategoryFilterTracker(dynamo_adapter, "user")


def test_increment_category_count(
    principal: SimplePrincipal,
    category_name: str,
    category_filter_tracker: CategoryFilterTracker,
    dynamo_adapter: MagicMock,
):
    category_filter_tracker.increment_category_count(
        principal, LifecycleStatus.SCHEDULED, category_name
    )
    dynamo_adapter.increment.assert_called_once()
    dynamo_adapter.update.assert_called_once()


def test_decrement_category_count(
    principal: SimplePrincipal,
    category_name: str,
    category_filter_tracker: CategoryFilterTracker,
    dynamo_adapter: MagicMock,
):
    category_filter_tracker.decrement_category_count(
        principal, LifecycleStatus.SCHEDULED, category_name
    )
    dynamo_adapter.decrement.assert_called_once()


def test_get_categories(
    principal: SimplePrincipal,
    category_filter_tracker: CategoryFilterTracker,
    dynamo_adapter: MagicMock,
):
    query_mock = MagicMock()
    dynamo_adapter.query_all.return_value = query_mock
    category_filter_tracker.get_categories(principal)
    dynamo_adapter.query_all.assert_called_once()


def test_get_categories_for_lifecycle_status(
    principal: SimplePrincipal,
    category_filter_tracker: CategoryFilterTracker,
    dynamo_adapter: MagicMock,
):
    query_mock = MagicMock()
    dynamo_adapter.query_all.return_value = query_mock
    category_filter_tracker.get_categories_for_lifecycle_status(
        principal, LifecycleStatus.SCHEDULED
    )
    dynamo_adapter.query_all.assert_called_once()


def test_invalid_category_type(principal: SimplePrincipal, dynamo_adapter: MagicMock):
    with pytest.raises(ValueError, match="Invalid category_type"):
        CategoryFilterTracker(dynamo_adapter, cast(Any, "invalid_type")).get_categories(
            principal
        )
