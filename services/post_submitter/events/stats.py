import logging

import praw
from praw import models as praw_models

from post_submitter.model import UpdateStatsPayload
from shared.analytics import AnalyticsManager


logger = logging.getLogger(__name__)


def update_post_stats(
    client: praw.Reddit,
    body: UpdateStatsPayload,
    analytics_manager: AnalyticsManager,
):
    submission: praw_models.Submission = client.submission(id=body["reddit_post_id"])

    analytics_manager.update_analytics_row_for_post(
        body["principal_id"],
        body["sort_key"],
        body["current_times_refreshed"],
        submission,
    )
