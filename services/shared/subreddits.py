from decimal import Decimal
from enum import Enum
from typing import cast, Literal, Optional, TypedDict

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.dynamo_filter import EqFilter, Filter as DynamoFilter, GtFilter
from shared.principal import Principal


class VerifiedStatus(str, Enum):
    VERIFIED = "verified"
    UNVERIFIED = "unverified"
    BANNED = "banned"


class _SubredditManagementFilterLookupsIndexRow(TypedDict):
    id: str
    sk: str
    name: str
    scheduled_count: int | Decimal
    completed_count: int | Decimal
    draft_count: int | Decimal
    attention_count: int | Decimal


PostCategoryLookupKeys = Literal[
    "attention_count", "completed_count", "draft_count", "scheduled_count"
]


class SubredditManagementRow(_SubredditManagementFilterLookupsIndexRow):
    last_touched: str
    verified_status: VerifiedStatus
    favorited: bool
    groups: set[str]
    note: str
    hidden_from_manager: bool


# TODO: In the future, you may want to consider linking subreddit suggestions at the account level
# rather than the context level, but this seems like overkill for the time being.


class SubredditManager:
    def __init__(self, adapter: DynamoAdapter):
        self._adapter = adapter

    def get_suggested_subreddits(self, principal: Principal, limit: int = 10):
        # TODO: The most recently used subreddits
        pass

    def get_favorited_subreddits(self, principal: Principal):
        return self._get_user_visible_subreddits(
            principal,
            EqFilter("favorited", True),
        )

    def _get_user_visible_subreddits(
        self, principal: Principal, filter: Optional[DynamoFilter]
    ):
        args = QueryArgsBuilder(_make_pid_key(principal), filter=filter).begins_with(
            "sk", "sr_"
        )
        results = list(self._adapter.query_all(args))
        results = cast(list[SubredditManagementRow], results)
        return [
            {
                "name": result["name"],
                "favorited": result["favorited"],
                "note": result["note"],
                "groups": sorted(result["groups"]),
            }
            for result in results
        ]

    def get_subreddits_for_drafts(
        self, principal: Principal, query: Optional[str] = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "draft_count", query
        )

    def get_subreddits_for_scheduled_posts(
        self, principal: Principal, query: Optional[str] = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "scheduled_count", query
        )

    def get_subreddits_for_attention_posts(
        self, principal: Principal, query: Optional[str] = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "attention_count", query
        )

    def get_subreddits_for_completed_posts(
        self, principal: Principal, query: Optional[str] = None
    ):
        return self._get_subreddit_names_for_post_category(
            principal, "completed_count", query
        )

    def _get_subreddit_names_for_post_category(
        self,
        principal: Principal,
        key_name: PostCategoryLookupKeys,
        query: Optional[str],
    ):
        query_string = f"sr_{query if query is not None else ''}"

        args = QueryArgsBuilder(
            _make_pid_key(principal),
            filter=GtFilter(key_name, 0),
            index_name="FilterLookups",
        ).begins_with("sk", query_string)

        results = list(self._adapter.query_all(args))
        results = cast(list[_SubredditManagementFilterLookupsIndexRow], results)

        return [subreddit_row["name"] for subreddit_row in results]

    def increment_draft_count(self, principal: Principal, subreddit_name: str):
        return self._increment_for_post_category(
            principal, subreddit_name, "draft_count"
        )

    def increment_scheduled_count(self, principal: Principal, subreddit_name: str):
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
    return {"name": "id", "value": principal.id_key}


def _make_subreddit_sort_key(subreddit_name: str) -> DynamoKey:
    return {"name": "sk", "value": f"sr_{subreddit_name.lower()}"}
