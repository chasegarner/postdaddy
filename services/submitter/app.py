import json
import logging
from typing import TypedDict, cast

# TODO: Use asyncpraw for better performance?
import praw  # type: ignore
from praw import exceptions  # type: ignore
from praw import models as praw_models  # type: ignore
from prawcore import exceptions as pc_exceptions  # type: ignore

from shared.model import SqsStandalonePostPayload
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret
from shared.scheduler import PostScheduler
from shared.secret import get_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import get_iso_time_string, require


logger = logging.getLogger(__name__)


REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")
DOMAIN_NAME = require("DOMAIN_NAME")
DEBUG = require("STAGE") != "prod"
POST_TABLE_NAME = require("POST_TABLE_NAME")
REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")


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

    application_secrets = cast(RedditSecret, get_secret(REDDIT_SECRET_NAME))

    failures: list[str] = []

    accessor = RedditConnectionsAccessor(REDDIT_ACCOUNTS_TABLE_NAME, DOMAIN_NAME, "")
    scheduler = PostScheduler(POST_TABLE_NAME)

    for record in records:
        body: SqsStandalonePostPayload = json.loads(record["body"])
        # queue_attributes = record["attributes"]
        # message_attributes = record["messageAttributes"]
        try:
            refresh_token = accessor.get_refresh_token(
                body["app_team_id"], body["account"]
            )
            _post_to_reddit(application_secrets, body, refresh_token, scheduler)
        except Exception:
            # TODO: DLQ should have a wait period
            logger.exception("Failed to make a post to Reddit, will send to DLQ")
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _post_to_reddit(
    auth_secrets: RedditSecret,
    body: SqsStandalonePostPayload,
    user_refresh_token: str,
    scheduler: PostScheduler,
):
    # Should also probably update the Dynamo record here...
    client = praw.Reddit(
        client_id=auth_secrets["client_id"],
        client_secret=auth_secrets["client_secret"],
        user_agent="web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
        refresh_token=user_refresh_token,
    )
    subreddit: praw_models.Subreddit = client.subreddit(body["contents"]["subreddit"])
    formatted_post = _format_post_for_praw(body, subreddit)

    try:
        submission = subreddit.submit(**formatted_post)  # type: ignore
    except (pc_exceptions.PrawcoreException, exceptions.PRAWException) as e:
        # TODO: Handle differerently if it's determined to be a non-retryable error vs a retryable one
        # TODO: Extract error description from exceptions
        scheduler.mark_post_as_failed(body["app_team_id"], body["sort_key"], "FAILURE")
        raise RuntimeError("Failed to post to reddit", e)

    submission = cast(praw_models.Submission, submission)
    post_date = get_iso_time_string()

    # TODO: This implementation of OC doesn't work. Posting should be the only thing that happens
    # here because we can get duplicate posts.
    # if body["contents"]["original_content"]:
    #     submission.mod.set_original_content()

    scheduler.mark_post_as_succeeded(
        body["app_team_id"],
        body["sort_key"],
        post_date,
        f"https://reddit.com{submission.permalink}",
    )


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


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
