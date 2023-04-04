import logging
from typing import Any, cast

import praw
from praw import models as praw_models

from post_submitter.context import SubmissionContext
from post_submitter.model import ConditionalDeletePostPayload
from shared.analytics import DeletionCause

logger = logging.getLogger(__name__)


def delete_if_necessary(
    client: praw.Reddit,
    body: ConditionalDeletePostPayload,
    context: SubmissionContext,
):
    submission: praw_models.Submission = cast(Any, client.submission(id=body["reddit_id"]))  # type: ignore

    if body["karma_threshold"] is None or submission.score < body["karma_threshold"]:
        logger.info("Delete condition met for post id %s", body["reddit_id"])
        submission.delete()
        context.analytics.mark_as_deleted(
            body["entity_id"],
            body["analytics_sort_key"],
            DeletionCause.DELETED_BY_AUTODELETE,
        )
    else:
        logger.info("Delete condition not met for post id %s", body["reddit_id"])
