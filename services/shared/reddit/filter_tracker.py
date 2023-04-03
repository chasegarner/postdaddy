"""Provides up-to-date account filters for post and post analytics views."""

from decimal import Decimal
from typing import Literal, TypedDict, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_expression import Expression, GtExpression, OrExpression
from shared.post_model import LifecycleStatus
from shared.principal import SimplePrincipal
from shared.util import get_iso_time_string

_SORT_KEY_NAME = "sk"
_USER_SORT_KEY_PREFIX = "usr_"
_SUBREDDIT_SORT_KEY_PREFIX = "sr_"

KnownCategoryTypes = Literal["user", "subreddit"]


class _FilterCountRowBase(TypedDict, total=False):
    scheduled: int | Decimal
    completed: int | Decimal
    draft: int | Decimal
    attention: int | Decimal


class _FilterCountRow(_FilterCountRowBase):
    id: str
    sk: str
    last_touched: str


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
        self._adapter.update(pkey, skey, {"last_touched": get_iso_time_string()})

    def decrement_category_count(
        self,
        principal: SimplePrincipal,
        status: LifecycleStatus,
        case_sensitive_category_name: str,
    ):
        pkey = _make_partition_key(principal)
        skey = _make_filter_sort_key(case_sensitive_category_name, self._category_type)
        self._adapter.decrement(
            pkey,
            skey,
            status,
        )

    def get_categories(self, principal: SimplePrincipal):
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
        )

    def get_categories_for_lifecycle_status(
        self, principal: SimplePrincipal, status: LifecycleStatus
    ):
        return self._get_categories(principal, GtExpression(status, 0))

    def _get_categories(
        self, principal: SimplePrincipal, filter_expression: Expression
    ):
        args = QueryArgsBuilder(
            _make_partition_key(principal),
            filter=filter_expression,
        ).begins_with(_SORT_KEY_NAME, _get_sort_key_prefix(self._category_type))

        results = list(self._adapter.query_all(args))
        results = cast(list[_FilterCountRow], results)

        return [
            _get_category_from_sort_key(category_row["sk"], self._category_type)
            for category_row in results
        ]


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
        raise ValueError("Invalid category_type")


def _make_filter_sort_key(
    case_sensitive_category_name: str, category_type: KnownCategoryTypes
) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _make_filter_sort_key_string(
            case_sensitive_category_name, category_type
        ),
    }


def _make_filter_sort_key_string(
    case_sensitive_category_name: str, category_type: KnownCategoryTypes
):
    return f"{_get_sort_key_prefix(category_type)}{case_sensitive_category_name}"


def _get_category_from_sort_key(sk: str, category_type: KnownCategoryTypes):
    return sk.removeprefix(_get_sort_key_prefix(category_type))
