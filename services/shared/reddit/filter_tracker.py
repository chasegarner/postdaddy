"""Provides up-to-date account filters for post and post analytics views."""

from decimal import Decimal
from typing import TypedDict, cast

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_expression import Expression, GtExpression, OrExpression
from shared.post_model import LifecycleStatus
from shared.principal import SimplePrincipal


_SORT_KEY_NAME = "sk"
_SORT_KEY_PREFIX = "usr_"


class _UsernameFilterCountRowBase(TypedDict, total=False):
    scheduled: int | Decimal
    completed: int | Decimal
    draft: int | Decimal
    attention: int | Decimal


class _UsernameFilterCountRow(_UsernameFilterCountRowBase):
    id: str
    sk: str


class AccountFilterTracker:
    def __init__(self, table_adapter: DynamoAdapter):
        self._adapter = table_adapter

    def increment_category_count(
        self,
        principal: SimplePrincipal,
        category: LifecycleStatus,
        case_sensitive_username: str,
    ):
        self._adapter.increment(
            _make_partition_key(principal),
            _make_sort_key(case_sensitive_username),
            category,
        )

    def decrement_category_count(
        self,
        principal: SimplePrincipal,
        category: LifecycleStatus,
        case_sensitive_username: str,
    ):
        self._adapter.decrement(
            _make_partition_key(principal),
            _make_sort_key(case_sensitive_username),
            category,
        )

    def get_accounts(self, principal: SimplePrincipal):
        return self._get_accounts(
            principal,
            OrExpression(
                [
                    GtExpression(LifecycleStatus.ATTENTION, 0),
                    GtExpression(LifecycleStatus.COMPLETED, 0),
                    GtExpression(LifecycleStatus.SCHEDULED, 0),
                ]
            ),
        )

    def get_accounts_for_category(
        self, principal: SimplePrincipal, category: LifecycleStatus
    ):
        return self._get_accounts(principal, GtExpression(category, 0))

    def _get_accounts(self, principal: SimplePrincipal, filter_expression: Expression):
        args = QueryArgsBuilder(
            _make_partition_key(principal),
            filter=filter_expression,
        ).begins_with(_SORT_KEY_NAME, _SORT_KEY_PREFIX)

        results = list(self._adapter.query_all(args))
        results = cast(list[_UsernameFilterCountRow], results)

        return [
            _get_username_from_sort_key(username_row["sk"]) for username_row in results
        ]


def _make_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {"name": "id", "value": _make_partition_key_string(principal)}


def _make_partition_key_string(principal: SimplePrincipal) -> str:
    return principal.id


def _make_sort_key(case_sensitive_username: str) -> DynamoKey:
    return {
        "name": _SORT_KEY_NAME,
        "value": _make_sort_key_string(case_sensitive_username),
    }


def _make_sort_key_string(case_sensitive_username: str):
    return f"{_SORT_KEY_PREFIX}{case_sensitive_username}"


def _get_username_from_sort_key(sk: str):
    return sk.removeprefix(_SORT_KEY_PREFIX)
