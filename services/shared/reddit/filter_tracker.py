"""Provides up-to-date account filters for post and post analytics views."""

from decimal import Decimal
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from shared.aws.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.aws.dynamo_expression import (
    AndExpression,
    BeginsWithFunctionExpression,
    Expression,
    GtExpression,
    OrExpression,
)
from shared.date import get_iso_time_string
from shared.post_model import LifecycleStatus
from shared.principal import SimplePrincipal

_SORT_KEY_NAME: Final = "sk"
_USER_SORT_KEY_PREFIX: Final = "usr_"
_SUBREDDIT_SORT_KEY_PREFIX: Final = "sr_"

KnownCategoryTypes = Literal["user", "subreddit"]


class _FilterCountRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    last_touched: ReadOnly[str]
    cs_name: ReadOnly[str]
    scheduled: ReadOnly[NotRequired[int | Decimal]]
    completed: ReadOnly[NotRequired[int | Decimal]]
    draft: ReadOnly[NotRequired[int | Decimal]]
    attention: ReadOnly[NotRequired[int | Decimal]]


class CategoryFilterTracker:
    def __init__(self, table_adapter: DynamoAdapter, category_type: KnownCategoryTypes):
        self._adapter = table_adapter
        self._category_type: KnownCategoryTypes = category_type

    def increment_category_count(
        self,
        principal: SimplePrincipal,
        status: LifecycleStatus,
        case_sensitive_category_name: str,
    ):
        pkey = _make_partition_key(principal)
        skey = _make_filter_sort_key(case_sensitive_category_name, self._category_type)
        self._adapter.increment(
            pkey,
            skey,
            status,
        )
        self._adapter.update(
            pkey,
            skey,
            {
                "last_touched": get_iso_time_string(),
                "cs_name": case_sensitive_category_name,
            },
        )

    def decrement_category_count(
        self,
        principal: SimplePrincipal,
        status: LifecycleStatus,
        category_name: str,
    ):
        pkey = _make_partition_key(principal)
        skey = _make_filter_sort_key(category_name, self._category_type)
        self._adapter.decrement(
            pkey,
            skey,
            status,
        )

    def get_count_for_category(
        self, principal: SimplePrincipal, category_name: str, status: LifecycleStatus
    ):
        row = self._adapter.read(
            _make_partition_key(principal),
            _make_filter_sort_key(category_name, self._category_type),
        )
        if not row:
            return 0
        row = cast(_FilterCountRow, row)
        # TODO (Immut): Need to test this
        count = cast(int | Decimal, row[str(status)])
        return int(count)

    def get_categories(
        self,
        principal: SimplePrincipal,
        *,
        query: str | None = None,
        limit: int | None = None,
    ):
        return self._get_categories(
            principal,
            OrExpression(
                [
                    GtExpression(LifecycleStatus.ATTENTION, 0),
                    GtExpression(LifecycleStatus.COMPLETED, 0),
                    GtExpression(LifecycleStatus.SCHEDULED, 0),
                    GtExpression(LifecycleStatus.DRAFT, 0),
                ]
            ),
            query,
            limit,
        )

    def get_categories_for_lifecycle_status(
        self,
        principal: SimplePrincipal,
        status: LifecycleStatus,
        *,
        query: str | None = None,
        limit: int | None = None,
    ):
        return self._get_categories(principal, GtExpression(status, 0), query, limit)

    def get_recents(
        self,
        principal: SimplePrincipal,
        *,
        limit: int | None = None,
    ):
        return self._get_recents(
            principal,
            OrExpression(
                [
                    GtExpression(LifecycleStatus.ATTENTION, 0),
                    GtExpression(LifecycleStatus.COMPLETED, 0),
                    GtExpression(LifecycleStatus.SCHEDULED, 0),
                    GtExpression(LifecycleStatus.DRAFT, 0),
                ]
            ),
            limit,
        )

    def get_recents_for_lifecycle_status(
        self,
        principal: SimplePrincipal,
        status: LifecycleStatus,
        *,
        limit: int | None = None,
    ):
        return self._get_recents(principal, GtExpression(status, 0), limit)

    def _get_categories(
        self,
        principal: SimplePrincipal,
        filter_expression: Expression,
        query: str | None,
        limit: int | None,
    ):
        if query:
            begins_with_query = (
                _get_sort_key_prefix(self._category_type) + query.strip().lower()
            )
        else:
            begins_with_query = _get_sort_key_prefix(self._category_type)
        args = QueryArgsBuilder(
            _make_partition_key(principal),
            filter=filter_expression,
            limit=limit,
        ).begins_with(_SORT_KEY_NAME, begins_with_query)

        results = list(self._adapter.query_all(args))
        results = cast(list[_FilterCountRow], results)

        return [category_row["cs_name"] for category_row in results]

    def _get_recents(
        self,
        principal: SimplePrincipal,
        filter_expression: Expression,
        limit: int | None,
    ):
        args = QueryArgsBuilder(
            _make_partition_key(principal),
            filter=AndExpression(
                [
                    filter_expression,
                    BeginsWithFunctionExpression(
                        _SORT_KEY_NAME, _get_sort_key_prefix(self._category_type)
                    ),
                ]
            ),
            index_name="Recents",
            ascending=False,
            limit=limit,
        ).all()

        results = list(self._adapter.query_all(args))
        results = cast(list[_FilterCountRow], results)

        return [category_row["cs_name"] for category_row in results]


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": "id", "value": _make_partition_key_string(principal)}


def _make_partition_key_string(principal: SimplePrincipal) -> str:
    return principal.id


def _get_sort_key_prefix(category_type: KnownCategoryTypes):
    if category_type == "user":
        return _USER_SORT_KEY_PREFIX
    elif category_type == "subreddit":
        return _SUBREDDIT_SORT_KEY_PREFIX
    else:
        error_message = "Invalid category_type"
        raise ValueError(error_message)


def _make_filter_sort_key(
    category_name: str, category_type: KnownCategoryTypes
) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _make_filter_sort_key_string(category_name, category_type),
    }


def _make_filter_sort_key_string(category_name: str, category_type: KnownCategoryTypes):
    return f"{_get_sort_key_prefix(category_type)}{category_name.lower()}"
