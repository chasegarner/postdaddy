import contextlib
import logging
import mimetypes
import pathlib
import traceback
from typing import Any, NotRequired, TypedDict, cast

import asyncpraw
from asyncpraw import exceptions, models as praw_models
from asyncpraw.models.reddit.submission import SubmissionModeration
from asyncpraw.models.reddit.subreddit import (
    SubredditFlair,
    SubredditLinkFlairTemplates,
)
from asyncprawcore import exceptions as pc_exceptions
import httpx
import requests

from post_submitter.context import SubmissionContext
from post_submitter.model import NewPostPayload, RetryableError
from post_submitter.prawwrap import run_praw_async_reddit_request
from shared.alerts import send_alarm, send_alert
from shared.analytics import PostDetails
from shared.metrics import MetricConstants, use_async_metrics
from shared.post_model import (
    DynamoStandalonePost,
    LifecycleStatus,
    PostCaveats,
    PostContentUploadInfo,
)
from shared.principal import SimplePrincipal, UserIdPrincipal
from shared.reddit.authorization import RedditAccountSettings
from shared.util import get_iso_time_string_from_epoch


class PrawSubmitArgumentsBase(TypedDict):
    title: str
    send_replies: bool
    nsfw: bool
    spoiler: bool
    flair_id: NotRequired[str]


class PrawSubmitTextContentArguments(PrawSubmitArgumentsBase):
    selftext: str


class PrawSubmitLinkContentArguments(PrawSubmitArgumentsBase):
    url: str


class PrawSubmitImageArguments(PrawSubmitArgumentsBase):
    image_path: str


class PrawSubmitVideoArguments(PrawSubmitArgumentsBase):
    video_path: str
    videogif: bool


PrawSubmitArguments = (
    PrawSubmitTextContentArguments
    | PrawSubmitLinkContentArguments
    | PrawSubmitImageArguments
    | PrawSubmitVideoArguments
)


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


async def post_to_reddit(
    client: asyncpraw.Reddit,
    body: NewPostPayload,
    context: SubmissionContext,
    reddit_account_settings: RedditAccountSettings,
    is_user_paid: bool,
):
    principal = UserIdPrincipal(body["entity_id"], body["context_id"], body["user_id"])
    post = context.scheduler.get_raw_post(principal, body["sort_key"])

    if not post:
        # The only time this should happen is if a user deletes a post between the time it is
        # enqueued and posted.
        # TODO: Add a metric to represent this
        logger.error(
            "Post with keys (%s, %s) does not exist",
            body["entity_id"],
            body["sort_key"],
        )
        return

    if post["lifecycle"] != LifecycleStatus.SCHEDULED:
        # This should never happen
        # TODO: Add a metric and an alarm to represent this, since it breaks a precondition
        logger.error(
            "Post with keys (%s, %s) is not in the scheduled state",
            post["entity_id"],
            post["sort_key"],
        )
        return

    logger.info("Preparing to submit a %s post", post["content"]["body"]["type"])

    async with run_praw_async_reddit_request("Reddit.subreddit"):
        try:
            subreddit: praw_models.Subreddit = cast(
                Any, await client.subreddit(post["content"]["subreddit"])
            )
        except:
            # TODO: Reschedule the post if it's a Reddit-side error
            pass
    async with run_praw_async_reddit_request("Subreddit.load"):
        try:
            await subreddit.load()
        except:
            # TODO: Reschedule the post if it's a Reddit-side error
            pass

    caveats: list[PostCaveats] = []

    try:
        submission_arguments, upload_info = await _prepare_post_for_praw(
            post, subreddit, context, reddit_account_settings, caveats, is_user_paid
        )
    except _MediaNotFoundError:
        context.scheduler.mark_post_as_failed(
            post,
            "Media content was removed from PostDaddy before the post was submitted",
        )
        return
    except _ThirdPartyMediaUploadFailedError as e:
        context.scheduler.mark_post_as_failed(
            post, f"Failed to upload media to {e.service_name}"
        )
        return
    except _RedgifsAccountNotLinkedError:
        context.scheduler.mark_post_as_failed(
            post,
            f"Reddit account {post['content']['account']} could not post adult NSFW content; was missing associated RedGIFs account at the time of posting",
        )
        return
    except Exception as e:
        logger.exception("Failed to prepare args to PRAW; probably a media file issue")
        send_post_failed_alarm(post, e)
        context.scheduler.mark_post_as_failed(
            post,
            "Failed to prepare the post; application error",
        )
        return

    logger.warning("Submitting post via PRAW: %s", submission_arguments)
    try:
        if "image_path" in submission_arguments:
            async with run_praw_async_reddit_request("Subreddit.submit_image"):
                submission = await subreddit.submit_image(**submission_arguments)  # type: ignore
        elif "video_path" in submission_arguments:
            async with run_praw_async_reddit_request("Subreddit.submit_video"):
                submission = await subreddit.submit_video(**submission_arguments)  # type: ignore
        else:
            async with run_praw_async_reddit_request("Subreddit.submit"):
                submission = await subreddit.submit(**submission_arguments)  # type: ignore
    except pc_exceptions.ServerError:
        logger.error(
            "Got a 500 back from Reddit, rescheduling to run in 5 minutes; id: %s",
            post["id"],
        )
        context.scheduler.reschedule_post(
            principal, post["sort_key"], retry_interval_in_seconds=300
        )
        return
    except exceptions.RedditAPIException as e:
        # TODO: Handle differerently if it's determined to be a non-retryable error vs a retryable one
        # TODO: Extract error description from exceptions
        error_type = e.items[0].error_type
        if error_type in _RETRYABLE_REDDIT_ERRORS:
            # TODO: This should respect retry/rate limiting settings.
            context.scheduler.reschedule_post(
                principal, post["sort_key"], retry_interval_in_seconds=900
            )
            return
        else:
            logger.exception("Hit a non-retryable or unknown Reddit error")
            if error_type in _NONRETRYABLE_REDDIT_ERRORS:
                send_post_failed_alarm(post, e, alarm=False)
                context.scheduler.mark_post_as_failed(post, str(e))
                return
            else:
                # Unknown error type
                send_post_failed_alarm(post, e, alarm=False, will_retry=True)
                raise RetryableError(str(e))
    except pc_exceptions.ResponseException as e:
        response: requests.Response = e.response
        if response.status_code >= 500:
            logger.error(
                "Got a %s back from Reddit, rescheduling to run in 5 minutes; id: %s",
                response.status_code,
                post["id"],
            )
            context.scheduler.reschedule_post(
                principal, post["sort_key"], retry_interval_in_seconds=300
            )
            return
        logger.exception(
            "PRAW got an exception, this is probably because of a token problem"
        )
        context.scheduler.mark_post_as_failed(
            post,
            f"Bad token; please relink Reddit account \"{post['content']['account']}\" and reschedule the post",
        )
        return
    except (
        exceptions.ClientException,
        pc_exceptions.AsyncPrawcoreException,
        TypeError,
        ValueError,
    ) as e:
        # These are most likely application-level failures (ie: my problem)
        logger.exception("An application level error occurred; %s", post["id"])
        send_post_failed_alarm(post, e)
        with contextlib.suppress(Exception):
            logger.error("Response is %s", e.response.text)  # type: ignore
        logger.error("Formatted post: %s", post)
        logger.error("PRAW formatted post: %s", submission_arguments)
        context.scheduler.mark_post_as_failed(
            post,
            f"Failed to submit post ({post['id']})",
        )
        return
    except Exception as e:
        logger.exception(
            "Caught a completely unexpected exception; body %s", post["id"]
        )
        send_post_failed_alarm(post, e)
        context.scheduler.mark_post_as_failed(
            post,
            f"Failed to submit post ({post['id']})",
        )
        return

    submission = cast(praw_models.Submission, submission)
    try:
        async with run_praw_async_reddit_request("Submission.load"):
            await submission.load()
    except:
        # TODO: May have to abandon everything else past this since submission will not be populated
        # Should retry on a Reddit-side error, maybe async sleep for a few seconds?
        # Need to set all caveats here
        # This is the only thing we can't really recover from
        # Definitely a metric/alarm worthy edge case
        # Need to figure out which fields submission won't contain if the load fails
        submission = None
        pass
    post_date = get_iso_time_string_from_epoch(submission.created_utc)

    try:
        if post["content"]["original_content"]:
            sub_moderation: SubmissionModeration = submission.mod
            async with run_praw_async_reddit_request(
                "SubmissionModeration.set_original_content",
                properties={
                    MetricConstants.PRINCIPAL_ID: principal.id,
                    MetricConstants.SERVICE_ACCOUNT_NAME: post["content"]["account"],
                    MetricConstants.POST_ID: post["id"],
                },
            ):
                await sub_moderation.set_original_content()
    except:
        logger.exception(
            "Setting original content flag failed for entity %s, post %s (Reddit submission %s)",
            post["entity_id"],
            post["id"],
            submission.id,
        )
        caveats.append("oc_failed")

    post = context.scheduler.mark_post_as_succeeded(
        post,
        post_date,
        submission.permalink,
        caveats,
        upload_info,
    )

    more_caveats: list[PostCaveats] = []

    if comments := post["content"]["comments"]:
        for comment in comments:
            account = comment.get("account")
            if account and account.lower() != post["content"]["account"].lower():
                logger.error("Posting comments as another account is not supported yet")
                continue
            try:
                async with run_praw_async_reddit_request("Submission.reply"):
                    await submission.reply(comment["body"])  # type: ignore
            except Exception:
                logger.exception("Posting a comment failed")
                more_caveats.append("comment_failed")

    try:
        details = PostDetails(
            score=submission.score,
            comment_count=submission.num_comments,
            account=submission.author,
            title=submission.title,
            subreddit_name=submission.subreddit.display_name,
            posted_date=post_date,
            reddit_content_id=submission.id,
            url=submission.permalink,
        )
    except Exception:
        # TODO: Alarm/metric here
        logger.exception(
            "Failed to get the first stats for a post, using a fallback; post info: %s",
            post,
        )
        details = PostDetails(
            score=0,
            comment_count=len(comments),
            account=post["content"]["account"],
            title=post["content"]["title"],
            subreddit_name=post["content"]["subreddit"],
            posted_date=post_date,
            reddit_content_id=submission.id,
            url="",
        )

    async with use_async_metrics() as analytics_write_metrics:
        analytics_write_metrics.put_dimensions(
            {MetricConstants.OPERATION: "WritePostAnalyticsRow"}
        )
        analytics_write_metrics.set_property(MetricConstants.PRINCIPAL_ID, principal.id)
        analytics_write_metrics.set_property(
            MetricConstants.SERVICE_ACCOUNT_NAME, post["content"]["account"]
        )
        analytics_write_metrics.set_property(MetricConstants.POST_ID, post["id"])
        try:
            analytics_sort_key = context.analytics.write_analytics_row_for_post(
                principal,
                post["sort_key"],
                post["id"],
                post["composite_key"],
                details,
            )
        except Exception:
            analytics_sort_key = None
            analytics_write_metrics.put_metric(MetricConstants.FAILURE, 1)
            more_caveats.append("analytics_failed")
            more_caveats.append("deletion_schedule_failed")
            logger.exception(
                "Failed to write an analytics row for post %s, entity %s (Reddit submission %s)",
                post["id"],
                post["entity_id"],
                submission.id,
            )
        else:
            analytics_write_metrics.put_metric(MetricConstants.SUCCESS, 1)
        finally:
            analytics_write_metrics.put_metric(MetricConstants.COUNT, 1)

    try:
        if analytics_sort_key is not None and post["deletion_options"]:
            karma_threshold = post["deletion_options"]["karma_threshold"]
            context.scheduler.schedule_post_deletion(
                post["entity_id"],
                post["sort_key"],
                post["composite_key"],
                analytics_sort_key,
                post["content"]["account"],
                submission.id,
                post_date,
                int(post["deletion_options"]["interval_in_hours"]),
                None if karma_threshold is None else int(karma_threshold),
            )
    except:
        # TODO
        more_caveats.append("deletion_schedule_failed")

    if more_caveats:
        context.scheduler.replace_post_caveats(post, [*caveats, *more_caveats])


async def _prepare_post_for_praw(
    dynamo_formatted_post: DynamoStandalonePost,
    subreddit: praw_models.Subreddit,
    context: SubmissionContext,
    reddit_account_settings: RedditAccountSettings,
    caveats: list[PostCaveats],
    is_user_paid: bool,
):
    base_post_content: PrawSubmitArgumentsBase = {
        "title": dynamo_formatted_post["content"]["title"],
        "nsfw": dynamo_formatted_post["content"]["nsfw"],
        "spoiler": dynamo_formatted_post["content"]["spoilers"],
        "send_replies": dynamo_formatted_post["content"]["send_replies_to_inbox"],
    }
    third_party_post_info: PostContentUploadInfo | None = None

    if flair_id := dynamo_formatted_post["content"].get("flair"):
        if await _does_flair_exist(flair_id, subreddit):
            base_post_content["flair_id"] = flair_id
        else:
            caveats.append("missing_flair")

    inner_content = dynamo_formatted_post["content"]["body"]
    entity_id = dynamo_formatted_post["entity_id"]
    principal_id = f"{entity_id}_{dynamo_formatted_post['context_id']}"
    principal = SimplePrincipal.from_id(principal_id)

    if inner_content["type"] == "media":
        file_record = context.filesystem.get_file_info(
            principal_id, inner_content["info"]["file_id"]
        )
        if not file_record:
            raise _MediaNotFoundError(
                f"Media with id {inner_content['info']['file_id']} not found"
            )

        # TODO: over18 applies to stuff like r/cigars but also r/ass...need another way to disambiguate the image host
        # Or just force the user to select a tag with a combo box with no default...
        use_imgvault = (
            file_record["classification"] == "nsfw" or subreddit.over18
        ) and file_record["type"] == "video"
        use_redgifs = (
            file_record["classification"] == "adult" and file_record["type"] == "video"
        )

        if use_imgvault or use_redgifs:

            if use_redgifs:
                service_name = "redgifs"
                account_to_use = reddit_account_settings["redgifs_account"]
                if account_to_use is None:
                    raise _RedgifsAccountNotLinkedError
                access_token = (
                    context.redgifs_connections_accessor.get_access_token_for_account(
                        principal, account_to_use
                    )
                )
                uploader = context.make_redgifs_uploader(access_token)
            else:
                service_name = "imgvault"
                user_key = context.imgvault_connections_accessor.get_user_key(principal)
                uploader = context.make_imgvault_uploader(user_key)
                account_to_use = None

            previous_upload_url = uploader.get_previous_upload_url(
                principal, file_record["id"]
            )
            if (
                is_user_paid
                or not previous_upload_url
                or await uploader.was_previous_upload_deleted(previous_upload_url)
            ):
                file_path = await _get_file_path_or_download(
                    inner_content["info"]["file_id"],
                    context.filesystem.get_publishing_url_for_file(file_record),
                    inner_content["info"]["mime_type"],
                )
                media_url = await uploader.upload_media(
                    principal, file_record, file_path
                )
                if media_url is None:
                    raise _ThirdPartyMediaUploadFailedError(service_name)
                post_content = {**base_post_content, "url": media_url}
                third_party_post_info = {"provider": service_name, "url": media_url}
                if account_to_use is not None:
                    third_party_post_info["username"] = account_to_use
            else:
                uploader.increment_completed_post_count_for_media(
                    principal, previous_upload_url
                )
                post_content = {**base_post_content, "url": previous_upload_url}
                third_party_post_info = {
                    "provider": service_name,
                    "url": previous_upload_url,
                }
                if account_to_use is not None:
                    third_party_post_info["username"] = account_to_use
        else:
            file_path = await _get_file_path_or_download(
                inner_content["info"]["file_id"],
                context.filesystem.get_publishing_url_for_file(file_record),
                file_record["mime"],
            )
            if file_record["type"] == "animation":
                post_content = {
                    **base_post_content,
                    "video_path": str(file_path),
                    "videogif": True,
                }
            elif file_record["type"] == "image":
                post_content = {**base_post_content, "image_path": str(file_path)}
            else:
                post_content = {
                    **base_post_content,
                    "video_path": str(file_path),
                    # TODO: Might need to make this true
                    "videogif": False,
                }
    elif inner_content["type"] == "text":
        post_content: PrawSubmitArguments = {
            **base_post_content,
            "selftext": inner_content["text"],
        }
    else:
        post_content: PrawSubmitArguments = {
            **base_post_content,
            "url": inner_content["link"],
        }

    return post_content, third_party_post_info


async def _does_flair_exist(flair_id: str, subreddit: praw_models.Subreddit):
    flair: SubredditFlair = subreddit.flair
    link_templates: SubredditLinkFlairTemplates = flair.link_templates
    try:
        async with run_praw_async_reddit_request(
            "SubredditLinkFlairTemplates.user_selectable"
        ):
            choices = [
                flair_obj async for flair_obj in link_templates.user_selectable()
            ]
    except (pc_exceptions.AsyncPrawcoreException, exceptions.PRAWException):
        logger.exception(
            "Could not resolve flair for subreddit %s", subreddit.display_name
        )
        return False
    return any(x["flair_template_id"] == flair_id for x in choices)


async def _get_file_path_or_download(file_id: str, file_url: str, file_mime_type: str):
    local_filename = f"{file_id}{_get_extension_for_mime_type(file_mime_type)}"
    local_file_match = pathlib.Path(f"/tmp/{local_filename}")  # noqa: S108
    if not local_file_match.exists():
        await _download_file(file_url, local_file_match)
    return local_file_match


def _get_extension_for_mime_type(mime_type: str):
    extension = mimetypes.guess_extension(mime_type)
    return extension if extension is not None else ""


async def _download_file(url: str, save_to_path: pathlib.Path):
    async with httpx.AsyncClient() as client, client.stream("GET", url) as r:
        r.raise_for_status()
        with save_to_path.open("wb") as f:
            async for chunk in r.aiter_bytes(chunk_size=8192):
                f.write(chunk)
    return save_to_path


class _MediaNotFoundError(Exception):
    pass


class _RedgifsAccountNotLinkedError(Exception):
    pass


class _ThirdPartyMediaUploadFailedError(Exception):
    def __init__(self, service_name: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.service_name = service_name.capitalize()


def cancel_post(body: NewPostPayload, context: SubmissionContext):
    principal = UserIdPrincipal(body["entity_id"], body["context_id"], body["user_id"])
    context.scheduler.mark_post_id_as_failed(
        principal,
        body["sort_key"],
        f"Could not connect to Reddit as user {body['account']}",
    )


def send_post_failed_alarm(
    post: DynamoStandalonePost,
    exception: Exception,
    alarm: bool = True,
    will_retry: bool = False,
):
    alert_func = send_alarm if alarm else send_alert
    alert_func(
        f"Failed to submit post with keys ({post['entity_id']}, {post['sort_key']}); will_retry: {will_retry}; exception {traceback.format_exception(None, exception, exception.__traceback__)}"
    )
