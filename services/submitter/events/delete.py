import logging

import praw  # type: ignore
from praw import models as praw_models  # type: ignore

from shared.model import SqsPostDeletionPayload
from shared.scheduler import PostScheduler


logger = logging.getLogger(__name__)


def delete_if_necessary(
    client: praw.Reddit,
    body: SqsPostDeletionPayload,
    scheduler: PostScheduler,
):
    submission: praw_models.Submission = client.submission(id=body["url"])  # type: ignore

    if body["karma_threshold"] is None or submission.score < body["karma_threshold"]:
        logger.warn(f"Delete condition met for post id {body['url']}")
        submission.delete()
        scheduler.mark_post_as_autodeleted(
            body["principal_id"], body["target_sort_key"]
        )
    else:
        logger.warn(f"Delete condition not met for post id {body['url']}")
