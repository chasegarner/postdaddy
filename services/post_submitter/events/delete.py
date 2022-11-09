import logging

import praw
from praw import models as praw_models

from post_submitter.model import ConditionalDeletePostPayload
from shared.analytics import AnalyticsManager


logger = logging.getLogger(__name__)


def delete_if_necessary(
    client: praw.Reddit,
    body: ConditionalDeletePostPayload,
    analytics_manager: AnalyticsManager,
):
    submission: praw_models.Submission = client.submission(id=body["reddit_id"])

    if body["karma_threshold"] is None or submission.score < body["karma_threshold"]:
        logger.info(f"Delete condition met for post id {body['reddit_id']}")
        submission.delete()
        analytics_manager.mark_as_autodeleted(
            body["principal_id"], body["analytics_sort_key"]
        )
    else:
        logger.info(f"Delete condition not met for post id {body['reddit_id']}")
