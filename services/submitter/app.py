import json
import logging
from typing import Any, TypedDict, cast

# TODO: Use asyncpraw for better performance?
import praw  # type: ignore
from praw import exceptions  # type: ignore
from praw import models as praw_models  # type: ignore
from prawcore import exceptions as pc_exceptions  # type: ignore

from shared.events.model import generate_batch_item_failures
from shared.model import (
    SqsPostMessageTypes,
    SqsPostDeletionPayload,
    SqsStandalonePostPayload,
)
from shared.reddit.accessor import get_praw_via_accessor
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.scheduler import PostScheduler
from shared.secret import get_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import get_iso_time_string, require


STAGE = require("STAGE")

if STAGE == "localstack":
    import boto3

    boto3.setup_default_session(region_name="us-west-2")

REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")
BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
DEBUG = STAGE != "prod"
POST_TABLE_NAME = require("POST_TABLE_NAME")
REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")


RETRYABLE_REDDIT_ERRORS = {"RATELIMIT", "SUBREDDIT_RATELIMIT"}

NONRETRYABLE_REDDIT_ERRORS = {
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

KNOWN_REDDIT_ERRORS = RETRYABLE_REDDIT_ERRORS.union(NONRETRYABLE_REDDIT_ERRORS)

logger = logging.getLogger(__name__)


class _PrawSubmitOptionalArguments(TypedDict, total=False):
    selftext: str
    url: str
    flair_id: str


class PrawSubmitArguments(_PrawSubmitOptionalArguments):
    title: str
    send_replies: bool
    nsfw: bool
    spoiler: bool


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    reddit_secret = cast(RedditSecret, get_secret(REDDIT_SECRET_NAME))

    failures: list[str] = []

    accessor = RedditConnectionsAccessor(
        REDDIT_ACCOUNTS_TABLE_NAME, BASE_API_ENDPOINT, ""
    )
    scheduler = PostScheduler(POST_TABLE_NAME)

    for record in records:
        body: SqsPostMessageTypes = json.loads(record["body"])
        # queue_attributes = record["attributes"]
        # message_attributes = record["messageAttributes"]

        client = get_praw_via_accessor(
            reddit_secret, accessor, body["principal_id"], body["account"]
        )
        try:
            if body["event_type"] == "post":
                _post_to_reddit(client, body, scheduler)
            elif body["event_type"] == "deletion":
                _delete_if_necessary(client, body, scheduler)
        except NonRetryableError as e:
            logger.exception("Failed to handle a post event")
            if e.send_to_dlq:
                failures.append(record["messageId"])
        except Exception:
            logger.exception("Completely unhandled exception during a post event")
            failures.append(record["messageId"])

    return generate_batch_item_failures(failures)


# Unknown errors
# Retryable errors
# Non-retryable errors


def _post_to_reddit(
    client: praw.Reddit,
    body: SqsStandalonePostPayload,
    scheduler: PostScheduler,
):
    subreddit: praw_models.Subreddit = client.subreddit(body["contents"]["subreddit"])
    formatted_post = _format_post_for_praw(body, subreddit)

    try:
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
        if error_type in RETRYABLE_REDDIT_ERRORS:
            # TODO: This should respect retry/rate limiting settings.
            scheduler.reschedule_post(
                body["principal_id"], body["sort_key"], retry_interval_in_seconds=900
            )
            return
        else:
            scheduler.mark_post_as_failed(
                body["principal_id"], body["sort_key"], str(e)
            )
            if error_type in NONRETRYABLE_REDDIT_ERRORS:
                raise NonRetryableError(str(e), send_to_dlq=False)
            else:
                # Unknown error type
                raise NonRetryableError(str(e), send_to_dlq=True)
    except (
        exceptions.ClientException,
        pc_exceptions.PrawcoreException,
        TypeError,
        ValueError,
    ) as e:
        # These are most likely application-level failures (ie: my problem)
        logger.error(f"An application level error occurred; {body['id']}")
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

    if body["deletion_options"]:
        scheduler.schedule_post_deletion(
            body["principal_id"],
            body["sort_key"],
            body["account"],
            submission.id,
            post_date,
            body["deletion_options"]["interval_in_hours"],
            body["deletion_options"]["karma_threshold"],
        )


def _delete_if_necessary(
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


def _format_post_for_praw(
    dynamo_formatted_post: SqsStandalonePostPayload, subreddit: praw_models.Subreddit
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


class NonRetryableError(Exception):
    def __init__(self, reason: str, send_to_dlq: bool, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
        self.send_to_dlq = send_to_dlq
