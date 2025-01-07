import logging
from typing import Final

import asyncpraw

from post_submitter.context import SubmissionContext
from post_submitter.events.common import delete_submission, load_submission
from post_submitter.model import ConditionalDeletePostPayload
from shared.analytics import RedditDeletionCause
from shared.reddit.post_model import AutomatedDeletionFailureCode

logger: Final = logging.getLogger(__name__)

# TODO: Currently if a deletion fails for any reason, it will fail without retrying. In some cases, attempt
# a retry.


async def delete_if_necessary(
    client: asyncpraw.Reddit,
    body: ConditionalDeletePostPayload,
    context: SubmissionContext,
):
    result = await load_submission(
        client,
        body["entity_id"],
        body["account"],
        body["post_sort_key"],
        body["reddit_id"],
    )

    if result["type"] == "error":
        if result["code"] == "transient_failure":
            mark_deletion_as_failed(context, body, "PD_REDDIT_LOAD_POST_FAILED")
            return

        if result["code"] == "failure":
            mark_deletion_as_failed(context, body, "PD_REDDIT_LOAD_POST_FAILED")
            return

    submission = result["submission"]

    if submission.removed_by_category is not None:
        logger.info("Post %s was already removed", body["reddit_id"])
        return

    if body["karma_threshold"] is None or submission.score < body["karma_threshold"]:
        logger.info("Delete condition met for post id %s", body["reddit_id"])

        deletion_result = await delete_submission(
            submission,
            body["entity_id"],
            body["account"],
            body["post_sort_key"],
        )

        if deletion_result["type"] == "error":
            mark_deletion_as_failed(context, body, "PD_REDDIT_DELETE_POST_FAILED")
            return

        context.analytics.mark_as_deleted(
            body["entity_id"],
            body["analytics_sort_key"],
            body["post_sort_key"],
            RedditDeletionCause.DELETED_BY_AUTODELETE,
        )
    else:
        logger.info("Delete condition not met for post id %s", body["reddit_id"])


def mark_deletion_as_failed(
    context: SubmissionContext,
    body: ConditionalDeletePostPayload,
    reason: AutomatedDeletionFailureCode,
):
    logger.warning(
        "Failed to delete post with keys (%s, %s), account: %s; reason: %s",
        body["entity_id"],
        body["post_sort_key"],
        body["account"],
        reason,
    )
    context.scheduler.mark_delete_as_failed(body["entity_id"], body["post_sort_key"])
