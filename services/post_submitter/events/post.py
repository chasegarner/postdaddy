import logging
from typing import TypedDict, cast

import praw
from praw import exceptions
from praw import models as praw_models
from prawcore import exceptions as pc_exceptions

from post_submitter.model import NewPostPayload, NonRetryableError
from shared.analytics import AnalyticsManager, PostDetails
from shared.scheduler import PostScheduler
from shared.util import get_iso_time_string, now


class _PrawSubmitOptionalArguments(TypedDict, total=False):
    selftext: str
    url: str
    flair_id: str


class PrawSubmitArguments(_PrawSubmitOptionalArguments):
    title: str
    send_replies: bool
    nsfw: bool
    spoiler: bool


_RETRYABLE_REDDIT_ERRORS = {"RATELIMIT", "SUBREDDIT_RATELIMIT"}

_NONRETRYABLE_REDDIT_ERRORS = {
    "SUBREDDIT_NOEXIST",
    "SUBREDDIT_NOTALLOWED",
    "NO_SELFS",
    "NO_LINKS",
    "IN_TIMEOUT",
    "BANNED_FROM_SUBREDDIT",
    "MUTED_FROM_SUBREDDIT",
    "DOMAIN_BANNED",
    "ALREADY_SUB",
    "BANNED_IP",
    "NO_TEXT",
    "VERIFIED_USER_REQUIRED",
    "NO_URL",
    "BAD_URL",
    "SUBREDDIT_NO_ACCESS",
    "BAD_SR_NAME",
    "TOO_SHORT",
    "TOO_LONG",
}

_KNOWN_REDDIT_ERRORS = _RETRYABLE_REDDIT_ERRORS.union(_NONRETRYABLE_REDDIT_ERRORS)

logger = logging.getLogger(__name__)


# TODO: Add metrics
def post_to_reddit(
    client: praw.Reddit,
    body: NewPostPayload,
    scheduler: PostScheduler,
    analytics_manager: AnalyticsManager,
):
    subreddit: praw_models.Subreddit = client.subreddit(body["contents"]["subreddit"])
    formatted_post = _format_post_for_praw(body, subreddit)

    try:
        logger.warn("Submitting post via PRAW: %s", formatted_post)
        submission = subreddit.submit(**formatted_post)  # type: ignore
    except pc_exceptions.ServerError:
        logger.error(
            f"Got a 500 back from Reddit, rescheduling to run in 5 minutes; id: {body['id']}"
        )
        scheduler.reschedule_post(
            body["principal_id"], body["sort_key"], retry_interval_in_seconds=300
        )
        return
    except exceptions.RedditAPIException as e:
        # TODO: Handle differerently if it's determined to be a non-retryable error vs a retryable one
        # TODO: Extract error description from exceptions
        error_type = e.items[0].error_type
        if error_type in _RETRYABLE_REDDIT_ERRORS:
            # TODO: This should respect retry/rate limiting settings.
            scheduler.reschedule_post(
                body["principal_id"], body["sort_key"], retry_interval_in_seconds=900
            )
            return
        else:
            scheduler.mark_post_as_failed(
                body["principal_id"], body["sort_key"], str(e)
            )
            if error_type in _NONRETRYABLE_REDDIT_ERRORS:
                raise NonRetryableError(str(e), send_to_dlq=False)
            else:
                # Unknown error type
                raise NonRetryableError(str(e), send_to_dlq=True)
    except pc_exceptions.ResponseException as e:
        logger.exception(
            "PRAW got an exception, this is probably because of a token problem"
        )
        scheduler.mark_post_as_failed(
            body["principal_id"],
            body["sort_key"],
            f"Bad token; please relink Reddit account \"{body['account']}\" and reschedule the post",
        )
        return
    except (
        exceptions.ClientException,
        pc_exceptions.PrawcoreException,
        TypeError,
        ValueError,
    ) as e:
        # These are most likely application-level failures (ie: my problem)
        logger.exception(f"An application level error occurred; {body['id']}")
        try:
            logger.error("Response is %s", e.response.text)  # type: ignore
        except:
            pass
        logger.error("SQS formatted post: %s", body)
        logger.error("PRAW formatted post: %s", formatted_post)
        scheduler.mark_post_as_failed(
            body["principal_id"],
            body["sort_key"],
            f"Application error; code {body['id']}",
        )
        raise NonRetryableError(str(e), send_to_dlq=True)
    except Exception as e:
        logger.error(f"Caught a completely unexpected exception; body {body['id']}")
        scheduler.mark_post_as_failed(
            body["principal_id"],
            body["sort_key"],
            f"Application error; code {body['id']}",
        )
        raise NonRetryableError(str(e), send_to_dlq=True)

    submission = cast(praw_models.Submission, submission)
    post_date = get_iso_time_string()

    # TODO: This implementation of OC doesn't work. Posting should be the only thing that happens
    # here because we can get duplicate posts.
    # if body["contents"]["original_content"]:
    #     submission.mod.set_original_content()

    if comment := body["contents"]["comment"]:
        try:
            submission.reply(comment)
        except Exception as e:
            logger.exception("Posting a comment failed")

    scheduler.mark_post_as_succeeded(
        body["principal_id"],
        body["sort_key"],
        post_date,
        submission.permalink,
    )

    # TODO: Having to reload the entire post here just to get the new keys is wasteful
    post = scheduler.get_post(body["principal_id"], body["sort_key"])

    if not post:
        raise RuntimeError("No way we can get here if the previous call succeeds")

    try:
        details = PostDetails(
            score=submission.score,
            comment_count=submission.num_comments,
            account=submission.author,
            title=submission.title,
            subreddit_name=submission.subreddit.display_name,
            posted_utc=submission.created_utc,
            reddit_content_id=submission.id,
        )
    except Exception:
        logger.exception(
            "Failed to get the first stats for a post, using a fallback; event info: %s",
            body,
        )
        details = PostDetails(
            score=0,
            comment_count=1 if comment else 0,
            account=post["account"],
            title=post["contents"]["title"],
            subreddit_name=post["contents"]["subreddit"],
            posted_utc=int(now().timestamp()),
            reddit_content_id=submission.id,
        )

    analytics_sort_key = analytics_manager.write_analytics_row_for_post(
        body["principal_id"],
        body["context_id"],
        body["id"],
        post["calendar_key"],
        post["composite_key"],
        details,
    )

    if body["deletion_options"]:
        scheduler.schedule_post_deletion(
            body["principal_id"],
            analytics_sort_key,
            body["account"],
            submission.id,
            post_date,
            body["deletion_options"]["interval_in_hours"],
            body["deletion_options"]["karma_threshold"],
        )


def _format_post_for_praw(
    dynamo_formatted_post: NewPostPayload, subreddit: praw_models.Subreddit
):
    post_content: PrawSubmitArguments = {
        "title": dynamo_formatted_post["contents"]["title"],
        "nsfw": dynamo_formatted_post["contents"]["nsfw"],
        "spoiler": dynamo_formatted_post["contents"]["spoilers"],
        "send_replies": dynamo_formatted_post["contents"]["send_replies_to_inbox"],
    }
    if content := dynamo_formatted_post["contents"].get("content"):
        post_content["selftext"] = content
    if link := dynamo_formatted_post["contents"].get("link"):
        post_content["url"] = link
    if flair_content := dynamo_formatted_post["contents"].get("flair"):
        flair_id = _resolve_flair_id(flair_content, subreddit)
        if flair_id:
            post_content["flair_id"] = flair_id

    # If the post doesn't have content or a link, assume it's a title-only selfpost.
    if "selftext" not in post_content and "url" not in post_content:
        post_content["selftext"] = ""

    return post_content


def _resolve_flair_id(flair_content: str, subreddit: praw_models.Subreddit):
    try:
        choices = list(subreddit.flair.link_templates.user_selectable())
    except (pc_exceptions.PrawcoreException, exceptions.PRAWException):
        raise RuntimeError("Failed to get possible subreddit flairs")
    try:
        return next(x for x in choices if x["flair_text"] == flair_content)[
            "flair_template_id"
        ]
    except Exception:
        # TODO: Add caveat output id
        return None
