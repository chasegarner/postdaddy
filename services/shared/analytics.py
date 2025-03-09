# TODO: This class should be updated to compute analytics based on the service type
# It should also use service-specific post schedulers rather than the base scheduler
# So basically, this should be given a similar treatment to PostScheduler where the
# variations are just wrapper classes around this one that performs the base operations.

from dataclasses import dataclass
from datetime import datetime, timedelta, tzinfo
from decimal import Decimal
import logging
from typing import Final, Literal, ReadOnly, TypedDict, cast

from shared.aws import dynamo_expression
from shared.aws.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.date import (
    DateRange,
    compute_rounded_date_with_offset,
    get_datetime_from_iso_string,
    get_iso_time_string,
    now,
)
from shared.principal import Principal, SimplePrincipal, UserIdPrincipal
from shared.reddit.post_model import (
    RedditDeletionCause,
    RedditInnerMutablePostAnalytics,
    RedditPostAnalytics,
)
from shared.scheduling.scheduler import PostScheduler

_PARTITION_KEY_NAME: Final = "entity_id"
_SORT_KEY_NAME: Final = "sort_key"

logger: Final = logging.getLogger(__name__)


@dataclass(frozen=True)
class PostStats:
    score: int
    comment_count: int


@dataclass(frozen=True)
class PostDetails(PostStats):
    account: str
    title: str
    subreddit_name: str
    posted_date: str
    reddit_content_id: str
    url: str


class BaseAnalytics(TypedDict):
    posts: int | Decimal  # Whitelisted (used as an accumulator)
    score: int | Decimal  # Whitelisted
    comments: int | Decimal  # Whitelisted


class _TimeAnalytics(TypedDict):
    aggregate: ReadOnly[Literal["daily"]]
    data: ReadOnly[dict[str, BaseAnalytics]]


class AllAnalytics(TypedDict):
    summary: ReadOnly[BaseAnalytics]
    time: ReadOnly[_TimeAnalytics]
    # per_account: ReadOnly[dict[str, BaseAnalytics]]
    # per_subreddit: ReadOnly[dict[str, BaseAnalytics]]


class AnalyticsManager:
    def __init__(self, analytics_adapter: DynamoAdapter, post_scheduler: PostScheduler):
        self._adapter = analytics_adapter
        self._post_scheduler = post_scheduler

    def write_analytics_row_for_post(
        self,
        principal: UserIdPrincipal,
        post_sort_key: str,
        post_id: str,
        post_composite_key: str,
        post_details: PostDetails,
    ):
        sort_key = build_analytics_row_sort_key(
            principal, post_details.posted_date, post_id
        )
        current_date = get_iso_time_string()
        analytics_row: RedditPostAnalytics = {
            _PARTITION_KEY_NAME: principal.entity_id,
            _SORT_KEY_NAME: sort_key,
            "composite_key": f"analytics_{post_composite_key}",
            "post_sort_key": post_sort_key,
            "posted_date": post_details.posted_date,
            "last_refreshed": current_date,
            "times_refreshed": 0,
            "deleted": False,
            "fire_date": _get_next_fire_date(post_details.posted_date),
            "type": "analytics",
            "service": "reddit",
            "analytics": {
                "account": str(post_details.account),
                "post_title": str(post_details.title),
                "subreddit": str(post_details.subreddit_name),
                "score": int(post_details.score),
                "comment_count": int(post_details.comment_count),
                "deletion_cause": None,
                "reddit_id": str(post_details.reddit_content_id),
                "url": post_details.url,
            },
        }
        self._adapter.write(analytics_row)
        self._post_scheduler.update_post_analytics(
            principal.entity_id,
            post_sort_key,
            {
                "comment_count": int(post_details.comment_count),
                "last_refreshed": current_date,
                "deleted": False,
                "deletion_cause": None,
                "score": int(post_details.score),
                "times_refreshed": 0,
            },
        )
        return sort_key

    def request_update_for_post(self, entity_id: str, sort_key: str):
        self._adapter.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {"fire_date": _get_nearest_five_minutes()},
        )

    def update_analytics_row_for_post(
        self,
        entity_id: str,
        sort_key: str,
        post_sort_key: str,
        post_date: str,
        current_times_refreshed: int | Decimal,
        post_stats: PostStats,
        *,
        deleted: bool,
    ):
        if not deleted and (next_date := _get_next_fire_date(post_date)) is not None:
            date_arg = {"fire_date": next_date}
        else:
            date_arg = {}
        current_date = get_iso_time_string()
        updates: RedditInnerMutablePostAnalytics = {
            "comment_count": post_stats.comment_count,
            "score": post_stats.score,
        }
        self._adapter.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {
                "analytics": updates,
                "last_refreshed": current_date,
                "times_refreshed": current_times_refreshed + 1,
                **date_arg,
            },
            merge_maps=True,
        )
        self._post_scheduler.update_post_analytics(
            entity_id,
            post_sort_key,
            {
                "score": post_stats.score,
                "comment_count": post_stats.comment_count,
                "last_refreshed": current_date,
                "times_refreshed": current_times_refreshed + 1,
            },
        )

    def perform_no_op_increment(
        self,
        entity_id: str,
        sort_key: str,
        post_sort_key: str,
        post_date: str,
        current_times_refreshed: int | Decimal,
    ):
        if (next_date := _get_next_fire_date(post_date)) is not None:
            date_arg = {"fire_date": next_date}
        else:
            date_arg = {}
        self._adapter.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {
                "times_refreshed": current_times_refreshed + 1,
                **date_arg,
            },
        )
        self._post_scheduler.update_post_analytics(
            entity_id,
            post_sort_key,
            {
                "times_refreshed": current_times_refreshed + 1,
            },
        )

    def mark_as_deleted(
        self,
        entity_id: str,
        sort_key: str,
        post_sort_key: str,
        reason: RedditDeletionCause,
    ):
        updates: RedditInnerMutablePostAnalytics = {"deletion_cause": reason}
        self._adapter.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {
                "analytics": updates,
            },
            merge_maps=True,
        )
        self._post_scheduler.update_post_analytics(
            entity_id, post_sort_key, {"deleted": True, "deletion_cause": reason}
        )

    def get_all_analytics_aggregated_by_day(
        self,
        principal: Principal,
        timezone: tzinfo,
        date_range: DateRange,
        *,
        accounts: list[str] | None,
        subreddits: list[str] | None,
        include_deleted: bool,
    ) -> AllAnalytics:
        if accounts is None:
            accounts = []
        if subreddits is None:
            subreddits = []

        posts = self._get_post_stats_for_date_range(
            principal,
            date_range=date_range,
            accounts=accounts,
            subreddits=subreddits,
            include_deleted=include_deleted,
        )

        summary_analytics: BaseAnalytics = {"posts": 0, "score": 0, "comments": 0}

        all_daily_analytics: dict[str, BaseAnalytics] = {}
        # all_subreddit_analytics: dict[str, BaseAnalytics] = {}
        # all_account_analytics: dict[str, BaseAnalytics] = {}

        for post in posts:
            # Global Analytics
            summary_analytics["posts"] += 1
            summary_analytics["score"] += post["analytics"]["score"]
            summary_analytics["comments"] += post["analytics"]["comment_count"]

            # Daily Analytics
            day = _get_simple_date_from_post_and_timezone(post["posted_date"], timezone)

            try:
                daily_analytics = all_daily_analytics[day]
            except KeyError:
                daily_analytics: BaseAnalytics = {"posts": 0, "score": 0, "comments": 0}
                all_daily_analytics[day] = daily_analytics

            daily_analytics["posts"] += 1
            daily_analytics["score"] += post["analytics"]["score"]
            daily_analytics["comments"] += post["analytics"]["comment_count"]

            # Subreddit Analytics
            # subreddit = post["subreddit"]

            # try:
            #     subreddit_analytics = all_subreddit_analytics[subreddit]
            # except KeyError:
            #     subreddit_analytics: BaseAnalytics = {
            #         "posts": 0,
            #         "score": 0,
            #         "comments": 0,
            #     }
            #     all_subreddit_analytics[subreddit] = subreddit_analytics

            # subreddit_analytics["posts"] += 1
            # subreddit_analytics["score"] += post["score"]
            # subreddit_analytics["comments"] += post["comment_count"]

            # Account Analytics
            # account = post["account"]

            # try:
            #     account_analytics = all_account_analytics[account]
            # except KeyError:
            #     account_analytics: BaseAnalytics = {
            #         "posts": 0,
            #         "score": 0,
            #         "comments": 0,
            #     }
            #     all_account_analytics[account] = account_analytics

            # account_analytics["posts"] += 1
            # account_analytics["score"] += post["score"]
            # account_analytics["comments"] += post["comment_count"]

        return {
            "summary": summary_analytics,
            "time": {"aggregate": "daily", "data": all_daily_analytics},
            # "per_account": all_account_analytics,
            # "per_subreddit": all_subreddit_analytics,
        }

    def _get_post_stats_for_all_time(
        self,
        principal: Principal,
        *,
        accounts: list[str],
        subreddits: list[str],
        include_deleted: bool,
    ):
        args = _make_query_args_builder(
            principal,
            accounts=accounts,
            subreddits=subreddits,
            include_deleted=include_deleted,
        ).begins_with(_SORT_KEY_NAME, f"analytics_{principal.context_id}_")
        results = self._adapter.query_all(args)
        return cast(list[RedditPostAnalytics], results)

    def _get_post_stats_for_date_range(
        self,
        principal: Principal,
        *,
        date_range: DateRange,
        accounts: list[str],
        subreddits: list[str],
        include_deleted: bool,
    ) -> list[RedditPostAnalytics]:
        args = _make_query_args_builder(
            principal,
            accounts=accounts,
            subreddits=subreddits,
            include_deleted=include_deleted,
        ).between_many(
            _SORT_KEY_NAME,
            _make_string_ranges_for_date_range(date_range),
            f"analytics_{principal.context_id}_",
        )
        results = self._adapter.query_all_parallel(args, task_name="GetPostAnalytics")
        return cast(list[RedditPostAnalytics], results)


def _make_query_args_builder(
    principal: Principal,
    *,
    accounts: list[str],
    subreddits: list[str],
    include_deleted: bool,
):
    analytics_filters: list[dynamo_expression.Expression] = []
    if accounts:
        analytics_filters.append(
            dynamo_expression.OrExpression(
                [
                    dynamo_expression.EqExpression("analytics.account", account)
                    for account in accounts
                ]
            )
        )
    if subreddits:
        analytics_filters.append(
            dynamo_expression.OrExpression(
                [
                    dynamo_expression.EqExpression("analytics.subreddit", subreddit)
                    for subreddit in subreddits
                ]
            )
        )
    if not include_deleted:
        analytics_filters.append(dynamo_expression.EqExpression("deleted", test=False))

    return QueryArgsBuilder(
        {"name": _PARTITION_KEY_NAME, "value": principal.entity_id},
        filter=(
            dynamo_expression.AndExpression(analytics_filters)
            if analytics_filters
            else None
        ),
    )


def _make_string_ranges_for_date_range(date_range: DateRange) -> list[tuple[str, str]]:
    # DynamoDB "BETWEEN" conditions are inclusive, so we add a day and remove 1 microsecond to get
    # the correct stamps.
    return [
        (
            get_iso_time_string(day),
            get_iso_time_string(day + timedelta(days=1, microseconds=-1)),
        )
        for day in date_range.get_days_in_range()
    ]


def _get_simple_date_from_post_and_timezone(iso_date: str, timezone: tzinfo):
    dt = get_datetime_from_iso_string(iso_date)
    offset_dt = dt.astimezone(timezone)
    return f"{offset_dt.year}-{offset_dt.month:02d}-{offset_dt.day:02d}"


def _get_nearest_five_minutes(dt: datetime | None = None):
    if not dt:
        dt = now()
    return compute_rounded_date_with_offset(dt, 60 * 5)


def _get_next_fire_date(iso_post_date: str):
    post_date = get_datetime_from_iso_string(iso_post_date)
    current_date = now()

    time_since_posted = current_date - post_date

    if time_since_posted < timedelta(hours=1):
        return _get_nearest_five_minutes(current_date + timedelta(minutes=15))  # 4
    elif time_since_posted < timedelta(hours=6):
        return _get_nearest_five_minutes(current_date + timedelta(hours=1))  # 5
    elif time_since_posted < timedelta(hours=24):
        return _get_nearest_five_minutes(current_date + timedelta(hours=3))  # 5
    elif time_since_posted < timedelta(days=4):
        return _get_nearest_five_minutes(current_date + timedelta(days=1))  # 3

    return None


def build_analytics_row_sort_key(
    principal: SimplePrincipal, posted_date: str, parent_post_id: str
):
    return f"analytics_{principal.context_id}_{posted_date}_{parent_post_id}"
