import logging
from typing import Any, cast

import asyncpraw
from asyncpraw import models as praw_models
from asyncprawcore import exceptions as pc_exceptions
import requests

from post_submitter.context import SubmissionContext
from post_submitter.model import UpdateStatsPayload
from post_submitter.prawwrap import run_praw_async_reddit_request
from shared.analytics import DeletionCause, PostStats

_KNOWN_ERROR_CODES = frozenset([503])

logger = logging.getLogger(__name__)


async def update_post_stats(
    client: asyncpraw.Reddit,
    body: UpdateStatsPayload,
    context: SubmissionContext,
):
    async with run_praw_async_reddit_request(
        "Reddit.submission", properties={"reddit_post_id": body["reddit_post_id"]}
    ):
        submission: praw_models.Submission = cast(Any, await client.submission(id=body["reddit_post_id"]))  # type: ignore

    try:
        post_details = PostStats(
            score=submission.score, comment_count=submission.num_comments
        )
    except pc_exceptions.ResponseException as e:
        response: requests.Response = e.response
        status_code = response.status_code
        if status_code not in _KNOWN_ERROR_CODES:
            logger.exception("Unknown error from Reddit when updating analytics")
        update_post_stats_no_op(body, context)
        return False
    except Exception:
        logger.exception(
            "Failed to update post details for Reddit submission; event info: %s", body
        )
        update_post_stats_no_op(body, context)
        return False
    else:
        if not body["deleted"] and submission.removed_by_category:
            context.analytics.mark_as_deleted(
                body["entity_id"],
                body["sort_key"],
                body["post_sort_key"],
                DeletionCause.DELETED_ON_REDDIT
                if submission.removed_by_category == "deleted"
                else DeletionCause.REMOVED_ON_REDDIT,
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
            deleted,
        )
        return True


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
