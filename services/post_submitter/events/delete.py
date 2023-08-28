import logging
from typing import Any, cast

import asyncpraw
from asyncpraw import models as praw_models

from post_submitter.context import SubmissionContext
from post_submitter.model import ConditionalDeletePostPayload
from post_submitter.prawwrap import run_praw_async_reddit_request
from shared.analytics import DeletionCause

logger = logging.getLogger(__name__)


async def delete_if_necessary(
    client: asyncpraw.Reddit,
    body: ConditionalDeletePostPayload,
    context: SubmissionContext,
):
    async with run_praw_async_reddit_request("Reddit.submission"):
        submission: praw_models.Submission = cast(Any, await client.submission(id=body["reddit_id"]))  # type: ignore

    if submission.removed_by_category is not None:
        logger.info("Post %s was already removed", body["reddit_id"])
        return

    if body["karma_threshold"] is None or submission.score < body["karma_threshold"]:
        logger.info("Delete condition met for post id %s", body["reddit_id"])
        async with run_praw_async_reddit_request("Submission.delete"):
            await submission.delete()
        context.analytics.mark_as_deleted(
            body["entity_id"],
            body["analytics_sort_key"],
            body["post_sort_key"],
            DeletionCause.DELETED_BY_AUTODELETE,
        )
    else:
        logger.info("Delete condition not met for post id %s", body["reddit_id"])
