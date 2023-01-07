import logging

import praw
from praw import models as praw_models

from post_submitter.context import SubmissionContext
from post_submitter.model import UpdateStatsPayload
from shared.analytics import PostStats


logger = logging.getLogger(__name__)


def update_post_stats(
    client: praw.Reddit,
    body: UpdateStatsPayload,
    context: SubmissionContext,
):
    submission: praw_models.Submission = client.submission(id=body["reddit_post_id"])

    try:
        post_details = PostStats(
            score=submission.score, comment_count=submission.num_comments
        )
    except Exception:
        logger.exception(
            "Failed to update post details for Reddit submission; event info: %s", body
        )
        context.analytics.perform_no_op_increment(
            body["principal_id"],
            body["sort_key"],
            body["posted_date"],
            body["current_times_refreshed"],
        )
        return False
    else:
        context.analytics.update_analytics_row_for_post(
            body["principal_id"],
            body["sort_key"],
            body["posted_date"],
            body["current_times_refreshed"],
            post_details,
        )
        return True
