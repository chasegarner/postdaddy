from decimal import Decimal
from enum import StrEnum
from typing import Literal, ReadOnly, TypedDict, cast

from indexing.handlers.subreddits.handler import SubredditMetadataHandler
from shared.aws.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.aws.dynamo_expression import (
    EqExpression,
    Expression as DynamoExpression,
    GtExpression,
)
from shared.date import get_iso_time_string
from shared.error import ResourceNotFoundError
from shared.principal import Principal


class VerifiedStatus(StrEnum):
    UNKNOWN = "unknown"
    VERIFIED = "verified"
    UNVERIFIED = "unverified"
    BANNED = "banned"


class _SubredditManagementFilterLookupsIndexRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[str]
    name: ReadOnly[str]
    scheduled_count: ReadOnly[int | Decimal]
    completed_count: ReadOnly[int | Decimal]
    draft_count: ReadOnly[int | Decimal]
    attention_count: ReadOnly[int | Decimal]


PostCategoryLookupKeys = Literal[
    "attention_count", "completed_count", "draft_count", "scheduled_count"
]


class SubredditManagementRow(_SubredditManagementFilterLookupsIndexRow):
    last_touched: ReadOnly[str]
    verified_status: ReadOnly[VerifiedStatus]
    favorited: ReadOnly[bool]
    tags: ReadOnly[set[str] | None]
    note: ReadOnly[str]
    hidden_from_manager: ReadOnly[bool]


class UserVisibleSubredditData(TypedDict):
    # TODO (PD-12): Add more here later
    favorited: ReadOnly[bool]


# TODO (PD-12): Pull some stats from the filters table rather than tracking them in 2 places
# TODO (PD-12): This should be refactored to link subreddit data/suggestions at the account level
# rather than the context level.


class SubredditManager:
    def __init__(self, adapter: DynamoAdapter, rules_handler: SubredditMetadataHandler):
        self._adapter = adapter
        self._rules_handler = rules_handler

    def manually_add_subreddit(self, principal: Principal, subreddit_name: str):
        # TODO (PD-12): This handles one at a time and doesn't scale very well
        self._write_empty_row_if_needed(principal, subreddit_name)
        self._adapter.update(
            _make_pid_key(principal),
            _make_subreddit_sort_key(subreddit_name),
            {"hidden_from_manager": False},
        )

    def _get_row(self, principal: Principal, subreddit_name: str):
        result = self._adapter.read(
            _make_pid_key(principal), _make_subreddit_sort_key(subreddit_name)
        )
        return cast(SubredditManagementRow | None, result)

    def _write_empty_row_if_needed(self, principal: Principal, subreddit_name: str):
        if existing_row := self._get_row(principal, subreddit_name):
            return existing_row

        normalized_subreddit_name = self._rules_handler.get_normalized_subreddit_name(
            subreddit_name
        )

        if not normalized_subreddit_name:
            error_message = 'Subreddit "{}" cannot be added to a list'
            raise ResourceNotFoundError(error_message)

        row = _make_empty_row(principal, normalized_subreddit_name)
        self._adapter.write(row)

        return row

    def get_user_info_for_subreddit(
        self, principal: Principal, subreddit_name: str
    ) -> UserVisibleSubredditData:
        row = self._get_row(principal, subreddit_name)
        if not row:
            return {"favorited": False}
        return {"favorited": row["favorited"]}

    def hide_subreddit_from_manager(self, principal: Principal, subreddit_name: str):
        # update hidden_from_manager if row exists
        self._adapter.update(
            _make_pid_key(principal),
            _make_subreddit_sort_key(subreddit_name),
            {"hidden_from_manager": True},
        )

    def get_suggested_subreddits(self, principal: Principal, limit: int = 10):
        # TODO (PD-12): The most recently used subreddits (these should already be in filters table)
        pass

    def get_favorited_subreddits(self, principal: Principal):
        return self._get_user_visible_subreddits(
            principal,
            EqExpression("favorited", test=True),
        )

    def _get_user_visible_subreddits(
        self, principal: Principal, filter_: DynamoExpression | None
    ):
        args = QueryArgsBuilder(_make_pid_key(principal), filter=filter_).begins_with(
            "sk", "sr_"
        )
        results = list(self._adapter.query_all(args))
        results = cast(list[SubredditManagementRow], results)
        return [
            {
                "name": result["name"],
                "favorited": result["favorited"],
                "note": result["note"],
                "tags": sorted(result["tags"]) if result["tags"] else [],
            }
            for result in results
        ]

    def get_subreddits_for_drafts(self, principal: Principal, query: str | None = None):
        return self._get_subreddit_names_for_post_category(
            principal, "draft_count", query
        )

    def get_subreddits_for_scheduled_posts(
        self, principal: Principal, query: str | None = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "scheduled_count", query
        )

    def get_subreddits_for_attention_posts(
        self, principal: Principal, query: str | None = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "attention_count", query
        )

    def get_subreddits_for_completed_posts(
        self, principal: Principal, query: str | None = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "completed_count", query
        )

    def _get_subreddit_names_for_post_category(
        self,
        principal: Principal,
        key_name: PostCategoryLookupKeys,
        query: str | None,
    ):
        query_string = f"sr_{query if query is not None else ''}"

        args = QueryArgsBuilder(
            _make_pid_key(principal),
            filter=GtExpression(key_name, 0),
            index_name="FilterLookups",
        ).begins_with("sk", query_string)

        results = list(self._adapter.query_all(args))
        results = cast(list[_SubredditManagementFilterLookupsIndexRow], results)

        return [subreddit_row["name"] for subreddit_row in results]

    def favorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._favorite_subreddit(principal, subreddit_name, favorited=True)

    def unfavorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._favorite_subreddit(principal, subreddit_name, favorited=False)

    def _favorite_subreddit(
        self, principal: Principal, subreddit_name: str, *, favorited: bool
    ):
        row = self._write_empty_row_if_needed(principal, subreddit_name)
        self._adapter.update(
            _make_pid_key(principal),
            _make_subreddit_sort_key(subreddit_name),
            {"favorited": favorited},
        )
        return row["name"]

    def increment_draft_count(self, principal: Principal, subreddit_name: str):
        self._write_empty_row_if_needed(principal, subreddit_name)
        return self._increment_for_post_category(
            principal, subreddit_name, "draft_count"
        )

    def increment_scheduled_count(self, principal: Principal, subreddit_name: str):
        self._write_empty_row_if_needed(principal, subreddit_name)
        return self._increment_for_post_category(
            principal, subreddit_name, "scheduled_count"
        )

    def increment_attention_count(self, principal: Principal, subreddit_name: str):
        return self._increment_for_post_category(
            principal, subreddit_name, "attention_count"
        )

    def increment_completed_count(self, principal: Principal, subreddit_name: str):
        return self._increment_for_post_category(
            principal, subreddit_name, "completed_count"
        )

    def _increment_for_post_category(
        self,
        principal: Principal,
        subreddit_name: str,
        key_name: PostCategoryLookupKeys,
    ):
        # insert row template if not exists
        # increment accordingly
        self._adapter.increment(
            _make_pid_key(principal), _make_subreddit_sort_key(subreddit_name), key_name
        )

    def decrement_draft_count(self, principal: Principal, subreddit_name: str):
        return self._decrement_for_post_category(
            principal, subreddit_name, "draft_count"
        )

    def decrement_scheduled_count(self, principal: Principal, subreddit_name: str):
        return self._decrement_for_post_category(
            principal, subreddit_name, "scheduled_count"
        )

    def decrement_attention_count(self, principal: Principal, subreddit_name: str):
        return self._decrement_for_post_category(
            principal, subreddit_name, "attention_count"
        )

    def decrement_completed_count(self, principal: Principal, subreddit_name: str):
        return self._decrement_for_post_category(
            principal, subreddit_name, "completed_count"
        )

    def _decrement_for_post_category(
        self,
        principal: Principal,
        subreddit_name: str,
        key_name: PostCategoryLookupKeys,
    ):
        self._adapter.decrement(
            _make_pid_key(principal), _make_subreddit_sort_key(subreddit_name), key_name
        )


def _make_pid_key(principal: Principal) -> DynamoKey:
    return {"name": "id", "value": _make_pid_string(principal)}


def _make_pid_string(principal: Principal) -> str:
    return principal.id


def _make_subreddit_sort_key(subreddit_name: str) -> DynamoKey:
    return {"name": "sk", "value": _make_subreddit_sort_key_string(subreddit_name)}


def _make_subreddit_sort_key_string(subreddit_name: str):
    return f"sr_{subreddit_name.lower()}"


def _make_empty_row(principal: Principal, normalized_subreddit_name: str):
    row: SubredditManagementRow = {
        "id": _make_pid_string(principal),
        "sk": _make_subreddit_sort_key_string(normalized_subreddit_name),
        "name": normalized_subreddit_name,
        "scheduled_count": 0,
        "completed_count": 0,
        "draft_count": 0,
        "attention_count": 0,
        "last_touched": get_iso_time_string(),
        "verified_status": VerifiedStatus.UNKNOWN,
        "favorited": False,
        "tags": None,
        "note": "",
        "hidden_from_manager": False,
    }
    return row
