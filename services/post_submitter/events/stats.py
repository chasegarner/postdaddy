import logging
from typing import TYPE_CHECKING, Final

import asyncpraw
from asyncprawcore import exceptions as pc_exceptions

from post_submitter.context import SubmissionContext
from post_submitter.events.common import load_submission
from post_submitter.model import UpdateStatsPayload
from shared.analytics import PostStats, RedditDeletionCause

if TYPE_CHECKING:
    import aiohttp


_KNOWN_ERROR_CODES: Final = frozenset([503])

logger: Final = logging.getLogger(__name__)


async def update_post_stats(
    client: asyncpraw.Reddit,
    body: UpdateStatsPayload,
    context: SubmissionContext,
):
    result = await load_submission(
        client,
        body["entity_id"],
        body["account"],
        body["post_sort_key"],
        body["reddit_post_id"],
    )

    if result["type"] == "error":
        logger.warning(
            "Failed to update post analytics for post with keys (%s, %s), account: %s",
            body["entity_id"],
            body["post_sort_key"],
            body["account"],
        )
        update_post_stats_no_op(body, context)
        return

    submission = result["submission"]

    try:
        post_details = PostStats(
            score=submission.score, comment_count=submission.num_comments
        )
    except pc_exceptions.ResponseException as e:
        response: aiohttp.ClientResponse = e.response
        status_code = response.status
        if status_code not in _KNOWN_ERROR_CODES:
            logger.exception("Unknown error from Reddit when updating analytics")
        update_post_stats_no_op(body, context)
        return
    except Exception:
        logger.exception(
            "Failed to update post details for Reddit submission; event info: %s", body
        )
        update_post_stats_no_op(body, context)
        return
    else:
        if not body["deleted"] and submission.removed_by_category:
            context.analytics.mark_as_deleted(
                body["entity_id"],
                body["sort_key"],
                body["post_sort_key"],
                (
                    RedditDeletionCause.DELETED_ON_REDDIT
                    if submission.removed_by_category == "deleted"
                    else RedditDeletionCause.REMOVED_ON_REDDIT
                ),
            )
            deleted = True
        elif body["deleted"]:
            deleted = True
        else:
            deleted = False
        context.analytics.update_analytics_row_for_post(
            body["entity_id"],
            body["sort_key"],
            body["post_sort_key"],
            body["posted_date"],
            body["current_times_refreshed"],
            post_details,
            deleted=deleted,
        )
        return


def update_post_stats_no_op(
    body: UpdateStatsPayload,
    context: SubmissionContext,
):
    context.analytics.perform_no_op_increment(
        body["entity_id"],
        body["sort_key"],
        body["post_sort_key"],
        body["posted_date"],
        body["current_times_refreshed"],
    )
