from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Optional, TypedDict, Union

from praw import models as praw_models

from shared.dynamo import DynamoAdapter
from shared.util import get_iso_time_string, get_iso_time_string_from_epoch


class PostAnalyticsRow(TypedDict):
    principal_id: str
    sort_key: str
    calendar_key: str
    account: str
    post_title: str
    score: int
    comment_count: int
    last_refreshed: str


class AnalyticsSummary(TypedDict):
    post_count: Union[int, Decimal]
    karma: Union[int, Decimal]
    response_count: Union[int, Decimal]


class DailyAnalytics(TypedDict):
    pass


@dataclass
class DateRange:
    start_date: datetime
    end_date: datetime


class AnalyticsManager:
    def __init__(self, analytics_adapter: DynamoAdapter):
        self._adapter = analytics_adapter

    def write_analytics_row_for_post(
        self, principal_id: str, context_id: str, post: praw_models.Submission
    ):
        # Should use the internal post UUID instead of the Reddit one
        posted_date = get_iso_time_string_from_epoch(int(post.created_utc))
        analytics: PostAnalyticsRow = {
            "principal_id": principal_id,
            "sort_key": f"analytics_{post.id}",
            "calendar_key": f"analytics_{context_id}_{posted_date}_{post.id}",
            "account": post.author,
            "post_title": post.title,
            "score": post.score,
            "comment_count": post.num_comments,
            "last_refreshed": get_iso_time_string(),
        }
        self._adapter.write(analytics)

    def build_full_analytics(
        self,
        principal_id: str,
        context_id: str,
        timezone: str,
        date_range: Optional[DateRange],
        accounts: Optional[list[str]],
        subreddits: Optional[list[str]],
    ):
        pass

    def _get_post_stats_for_date_range(
        self,
        principal_id: str,
        context_id: str,
        timezone: str,
        date_range: Optional[DateRange],
        accounts: Optional[list[str]],
        subreddits: Optional[list[str]],
    ) -> list[PostAnalyticsRow]:
        return []

    def _compute_analytics(self, rows: list[PostAnalyticsRow]):
        pass
