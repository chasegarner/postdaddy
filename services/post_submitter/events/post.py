from enum import StrEnum
import logging
import mimetypes
import pathlib
import subprocess
import time
import traceback
from typing import Any
import uuid

import asyncpraw
from asyncpraw import models as praw_models
import httpx

from post_submitter.context import SubmissionContext
from post_submitter.events.common import (
    PrawSubmitArguments,
    PrawSubmitArgumentsBase,
    get_post_flair,
    load_submission,
    load_subreddit,
    post_comment_on_submission,
    set_oc_flag_on_post,
    submit_post,
)
from post_submitter.model import FallbackSubmission, FallbackSubreddit, NewPostPayload
from shared.alerts import send_alarm, send_alert
from shared.analytics import PostDetails
from shared.content.filesystem import FileRecord
from shared.date import get_iso_time_string_from_epoch
from shared.metrics import MetricConstants, use_async_metrics
from shared.post_model import (
    Comment,
    DynamoStandalonePost,
    LifecycleStatus,
    PostCaveats,
    PostContentUploadInfo,
)
from shared.principal import SimplePrincipal, UserIdPrincipal
from shared.reddit.authorization import RedditAccountSettings

_RETRYABLE_REDDIT_ERRORS = {"RATELIMIT", "SUBREDDIT_RATELIMIT"}

_NONRETRYABLE_REDDIT_ERRORS = {
    "ALREADY_SUB",
    "BAD_URL",
    "BAD_SR_NAME",
    "BANNED_FROM_SUBREDDIT",
    "BANNED_IP",
    "DOMAIN_BANNED",
    "IMAGES_NOTALLOWED",
    "INVALID_CROSSPOST_THING",
    "INVALID_OPTION",
    "IN_TIMEOUT",
    "MEDIA_UPLOADS_NOTALLOWED",
    "MUTED_FROM_SUBREDDIT",
    "NO_IMAGES",
    "NO_LINKS",
    "NO_SELFS",
    "NO_TEXT",
    "NO_URL",
    "NO_VIDEOS",
    "ONLY_IMAGES_ALLOWED",
    "ONLY_VIDEOS_ALLOWED",
    "OVER18_SUBREDDIT_CROSSPOST",
    "QUARANTINE_REQUIRES_VERIFICATION",
    "SUBMIT_VALIDATION_BODY_BLACKLISTED_STRING",
    "SUBMIT_VALIDATION_BODY_NOT_ALLOWED",
    "SUBMIT_VALIDATION_BODY_REGEX_REQUIREMENT",
    "SUBMIT_VALIDATION_BODY_REQUIRED",
    "SUBMIT_VALIDATION_BODY_REQUIREMENT",
    "SUBMIT_VALIDATION_FLAIR_REQUIRED",
    "SUBMIT_VALIDATION_MAX_LENGTH",
    "SUBMIT_VALIDATION_MIN_LENGTH",
    "SUBMIT_VALIDATION_LINK_BLACKLIST",
    "SUBMIT_VALIDATION_LINK_WHITELIST",
    "SUBMIT_VALIDATION_REPOST",
    "SUBMIT_VALIDATION_TITLE_BLACKLISTED_STRING",
    "SUBMIT_VALIDATION_TITLE_REGEX_REQUIREMENT",
    "SUBMIT_VALIDATION_TITLE_REQUIREMENT",
    "SUBREDDIT_NO_ACCESS",
    "SUBREDDIT_NOEXIST",
    "SUBREDDIT_NOTALLOWED",
    "SUBREDDIT_OUTBOUND_MENTIONS_DISALLOWED",
    "SUBREDDIT_REQUIRED",
    # "THREAD_LOCKED",
    "TOO_LONG",
    "TOO_SHORT",
    "USERNAME_OUTBOUND_MENTIONS_DISALLOWED",
    "VERIFIED_USER_REQUIRED",
}
_DEFAULT_VIDEO_THUMBNAIL_PATH = pathlib.Path(
    "/var/task/resources/video-placeholder.png"
)

logger = logging.getLogger(__name__)


async def post_to_reddit(
    client: asyncpraw.Reddit,
    body: NewPostPayload,
    context: SubmissionContext,
    reddit_account_settings: RedditAccountSettings,
    *,
    is_user_paid: bool,
):
    principal = UserIdPrincipal(body["entity_id"], body["context_id"], body["user_id"])
    post = context.scheduler.get_raw_post(principal, body["sort_key"])

    if not post:
        # The only time this should happen is if a user deletes a post between the time it is
        # enqueued and posted.
        async with use_async_metrics() as missing_post_metric:
            missing_post_metric.put_dimensions(
                {MetricConstants.EVENT: "PostDeletedBetweenEnqueueAndPost"}
            )
            missing_post_metric.set_property(MetricConstants.PRINCIPAL_ID, principal.id)
            missing_post_metric.set_property(
                MetricConstants.SERVICE_ACCOUNT_NAME, body["account"]
            )
            missing_post_metric.set_property(MetricConstants.POST_ID, body["id"])
            missing_post_metric.put_metric(MetricConstants.COUNT, 1)
        logger.error(
            "Post with keys (%s, %s) does not exist",
            body["entity_id"],
            body["sort_key"],
        )
        return

    if post["lifecycle"] != LifecycleStatus.SCHEDULED:
        # This should never happen since this is the only service that modifies a post's lifecycle.
        # There's also a guard in the PostLoaderService that prevents these posts from being loaded.
        # However, when I introduce draft posts, switching the post back to a draft from scheduled
        # could cause this to trigger.
        async with use_async_metrics() as bad_lifecycle_metric:
            bad_lifecycle_metric.put_dimensions(
                {MetricConstants.EVENT: "PostLifecycleNotScheduled"}
            )
            bad_lifecycle_metric.set_property(
                MetricConstants.PRINCIPAL_ID, principal.id
            )
            bad_lifecycle_metric.set_property(
                MetricConstants.SERVICE_ACCOUNT_NAME, post["content"]["account"]
            )
            bad_lifecycle_metric.set_property(MetricConstants.POST_ID, post["id"])
            bad_lifecycle_metric.put_metric(MetricConstants.COUNT, 1)
        logger.error(
            "Post with keys (%s, %s) is not in the scheduled state",
            post["entity_id"],
            post["sort_key"],
        )
        return

    logger.info("Preparing to submit a %s post", post["content"]["body"]["type"])

    subreddit_result = await load_subreddit(
        client,
        post["content"]["subreddit"],
        entity_id=principal.entity_id,
        account_name=post["content"]["account"],
    )

    if subreddit_result["type"] == "error":
        if subreddit_result["code"] == "failure":
            context.scheduler.mark_post_as_failed(
                post,
                ["PD_SUBREDDIT_LOAD_FAILURE"],
            )
            return
        elif subreddit_result["code"] == "subreddit_noexist":
            context.scheduler.mark_post_as_failed(
                post,
                ["PD_SUBREDDIT_NOEXIST"],
            )
            return
        elif subreddit_result["code"] == "user_not_authorized":
            context.scheduler.mark_post_as_failed(
                post,
                ["PD_SUBREDDIT_USER_NOT_AUTHORIZED"],
            )
            return
        elif subreddit_result["code"] == "transient_failure":
            context.scheduler.reschedule_post(
                principal, post["sort_key"], retry_interval_in_seconds=300
            )
            logger.warning(
                "Subreddit info for r/%s failed to load. Post for entity %s, account %s has been rescheduled 5 minutes from now",
                post["content"]["subreddit"],
                principal.entity_id,
                post["content"]["account"],
            )
            return

    subreddit = subreddit_result["subreddit"]

    caveats: list[PostCaveats] = []

    try:
        submission_arguments, upload_info = await _prepare_post_for_praw(
            post,
            subreddit,
            context,
            reddit_account_settings,
            caveats,
            is_user_paid=is_user_paid,
        )
    except _MediaNotFoundError:
        context.scheduler.mark_post_as_failed(
            post,
            ["PD_MEDIA_MISSING"],
        )
        return
    except _ThirdPartyMediaUploadFailedError as e:
        context.scheduler.mark_post_as_failed(
            post, [f"PD_{e.service_name.upper()}_UPLOAD_FAILURE"]
        )
        return
    except _RedgifsAccountNotLinkedError:
        context.scheduler.mark_post_as_failed(
            post,
            ["PD_REDGIFS_NOT_LINKED"],
        )
        return
    except Exception as e:
        logger.exception("Failed to prepare args to PRAW; probably a media file issue")
        send_post_failed_alarm(post, e)
        context.scheduler.mark_post_as_failed(
            post,
            ["PD_APPLICATION_ERROR"],
        )
        return

    post_submission_result = await submit_post(subreddit, submission_arguments, {})
    fallback_created_utc = time.time()

    if post_submission_result["type"] == "error":
        if post_submission_result["code"] == "failure-codes":
            if all(
                code in _RETRYABLE_REDDIT_ERRORS
                for code in post_submission_result["codes"]
            ):
                # TODO: This should respect retry/rate limiting settings.
                context.scheduler.reschedule_post(
                    principal, post["sort_key"], retry_interval_in_seconds=900
                )
                return
            unknown_codes = [
                code
                for code in post_submission_result["codes"]
                if code not in _NONRETRYABLE_REDDIT_ERRORS
            ]
            if unknown_codes:
                logger.critical(
                    "Received a non-recognized error code(s) %s", unknown_codes
                )
                send_alert(
                    f"Post submitted received an unrecognized Reddit error code(s) {unknown_codes}"
                )
            context.scheduler.mark_post_as_failed(
                post, [f"REDDIT_{code}" for code in post_submission_result["codes"]]
            )
            send_post_failed_alarm(
                post, post_submission_result["exception"], alarm=False
            )
            return
        elif post_submission_result["code"] == "failure":
            send_post_failed_alarm(
                post, post_submission_result["exception"], alarm=False
            )
            context.scheduler.mark_post_as_failed(
                post,
                ["PD_APPLICATION_ERROR"],
            )
            return
        elif post_submission_result["code"] == "transient_failure":
            logger.error(
                "Got a 5xx response from Reddit, rescheduling to run in 5 minutes; id: %s",
                post["id"],
            )
            context.scheduler.reschedule_post(
                principal, post["sort_key"], retry_interval_in_seconds=300
            )
            return

    submission_skeleton = post_submission_result["submission"]

    # We could do "await submission_request.load()" instead, but we're trying to reuse code from elsewhere
    load_submission_result = await load_submission(
        client,
        principal.entity_id,
        post["content"]["account"],
        post["id"],
        submission_skeleton.id,
    )

    if load_submission_result["type"] == "error":
        # TODO: Attempt a few retries before falling back if the error is transient
        submission = FallbackSubmission(
            id=submission_skeleton.id,
            created_utc=fallback_created_utc,
            score=1,
            num_comments=0,
            author=post["content"]["account"],
            title=post["content"]["title"],
            subreddit=FallbackSubreddit(display_name=subreddit.display_name),
            permalink=f"https://reddit.com/{submission_skeleton.id}",
        )
    else:
        submission = load_submission_result["submission"]

    post_date = get_iso_time_string_from_epoch(submission.created_utc)

    if post["content"]["original_content"]:
        if isinstance(submission, FallbackSubmission):
            caveats.append("oc_failed")
        else:
            set_oc_result = await set_oc_flag_on_post(
                submission, principal.id, post["content"]["account"], post["id"]
            )

            if set_oc_result["type"] == "error":
                caveats.append("oc_failed")

    post = context.scheduler.mark_post_as_succeeded(
        post,
        post_date,
        submission.permalink,
        upload_info,
    )

    if (comments := post["content"]["comments"]) and (
        isinstance(submission, FallbackSubmission)
        or not await _post_comments_on_post(
            submission,
            comments,
            entity_id=principal.entity_id,
            posting_account_name=post["content"]["account"],
            post_id=post["id"],
        )
    ):
        caveats.append("comment_failed")

    post_details = PostDetails(
        score=submission.score,
        comment_count=submission.num_comments,
        account=submission.author,
        title=submission.title,
        subreddit_name=submission.subreddit.display_name,
        posted_date=post_date,
        reddit_content_id=submission.id,
        url=submission.permalink,
    )

    if (
        analytics_sort_key := await _write_post_analytics_row(
            context, principal, post, post_details
        )
    ) is None:
        caveats.append("analytics_failed")
        caveats.append("deletion_schedule_failed")

    if (
        analytics_sort_key is not None
        and not await _write_post_deletion_row_if_necessary(
            context,
            principal.entity_id,
            post,
            analytics_sort_key,
            submission.id,
            post_date,
        )
    ):
        caveats.append("deletion_schedule_failed")

    if caveats:
        context.scheduler.attach_post_caveats(post, caveats)


async def _post_comments_on_post(
    submission: praw_models.Submission,
    comments: list[Comment],
    *,
    entity_id: str,
    posting_account_name: str,
    post_id: str,
):
    all_succeeded = True
    for comment in comments:
        account = comment.get("account")
        if account and account.lower() != posting_account_name.lower():
            logger.error("Posting comments as another account is not supported yet")
            continue
        post_comment_result = await post_comment_on_submission(
            submission,
            comment["body"],
            entity_id=entity_id,
            account_name=posting_account_name,
            post_id=post_id,
        )
        if post_comment_result["type"] == "error":
            all_succeeded = False
    return all_succeeded


async def _write_post_analytics_row(
    context: SubmissionContext,
    principal: UserIdPrincipal,
    post: DynamoStandalonePost,
    post_details: PostDetails,
):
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
                post_details,
            )
        except Exception:
            analytics_sort_key = None
            analytics_write_metrics.put_metric(MetricConstants.FAILURE, 1)
            logger.exception(
                "Failed to write an analytics row for post %s, entity %s",
                post["id"],
                post["entity_id"],
            )
        else:
            analytics_write_metrics.put_metric(MetricConstants.SUCCESS, 1)
        finally:
            analytics_write_metrics.put_metric(MetricConstants.COUNT, 1)

    return analytics_sort_key


async def _write_post_deletion_row_if_necessary(
    context: SubmissionContext,
    entity_id: str,
    post: DynamoStandalonePost,
    analytics_sort_key: str,
    reddit_submission_id: str,
    post_date: str,
):
    if not post["deletion_options"]:
        return True
    karma_threshold = post["deletion_options"]["karma_threshold"]
    async with use_async_metrics() as deletion_metrics:
        deletion_metrics.put_dimensions(
            {MetricConstants.OPERATION: "WritePostAnalyticsRow"}
        )
        deletion_metrics.set_property(MetricConstants.ENTITY_ID, entity_id)
        deletion_metrics.set_property(
            MetricConstants.SERVICE_ACCOUNT_NAME, post["content"]["account"]
        )
        deletion_metrics.set_property(MetricConstants.POST_ID, post["id"])
        deletion_metrics.set_property(
            MetricConstants.REDDIT_CONTENT_ID, reddit_submission_id
        )
        try:
            context.scheduler.schedule_post_deletion(
                post["entity_id"],
                post["sort_key"],
                post["composite_key"],
                analytics_sort_key,
                post["content"]["account"],
                reddit_submission_id,
                post_date,
                int(post["deletion_options"]["interval_in_hours"]),
                None if karma_threshold is None else int(karma_threshold),
            )
        except Exception:
            logger.exception(
                "Failed to write an deletion row for post %s, entity %s (Reddit submission %s)",
                post["id"],
                post["entity_id"],
                reddit_submission_id,
            )
            return False
        finally:
            deletion_metrics.put_metric(MetricConstants.COUNT, 1)
    return True


class UploadService(StrEnum):
    DIRECT = "Direct"
    IMGVAULT = "imgvau.lt"
    REDGIFS = "RedGIFs"


# If you make changes to this function, changes must also be made in "FormImageInput.tsx"
# You must also update the documentation page
def _determine_upload_service(
    file_record: FileRecord, subreddit: praw_models.Subreddit
) -> UploadService:
    if file_record["type"] == "image":
        if subreddit.allow_images:
            return UploadService.DIRECT
        return (
            UploadService.REDGIFS
            if file_record["classification"] == "adult"
            else UploadService.IMGVAULT
        )
    elif file_record["type"] == "video":
        if (
            subreddit.over18
            or not subreddit.allow_videos
            or file_record["classification"] != "sfw"
        ):
            return (
                UploadService.REDGIFS
                if file_record["classification"] == "adult"
                else UploadService.IMGVAULT
            )
        return UploadService.DIRECT
    else:
        if subreddit.allow_videogifs:
            return UploadService.DIRECT
        return (
            UploadService.REDGIFS
            if file_record["classification"] == "adult"
            else UploadService.IMGVAULT
        )


def _generate_video_thumbnail(video_file_path: pathlib.Path):
    output_filename = pathlib.Path(f"/tmp/{uuid.uuid4()}.jpg")  # noqa: S108
    ffmpeg_command = [
        "ffmpeg",
        "-i",
        str(video_file_path),
        "-ss",
        "00:00:00.000",
        "-frames:v",
        "1",
        "-update",
        "true",
        str(output_filename),
    ]
    logger.info("Generating video thumbnail with command: %s", " ".join(ffmpeg_command))
    try:
        subprocess.run(ffmpeg_command, check=True)  # noqa: S603
    except subprocess.CalledProcessError:
        logger.exception("Failed to run ffmpeg command")
        return None
    return output_filename


async def _prepare_post_for_praw(
    dynamo_formatted_post: DynamoStandalonePost,
    subreddit: praw_models.Subreddit,
    context: SubmissionContext,
    reddit_account_settings: RedditAccountSettings,
    caveats: list[PostCaveats],
    *,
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
        if await _does_flair_exist(
            flair_id,
            subreddit,
            dynamo_formatted_post["entity_id"],
            dynamo_formatted_post["content"]["account"],
        ):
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
            error_message = (
                f"Media with id {inner_content['info']['file_id']} not found"
            )
            raise _MediaNotFoundError(error_message)

        # TODO: over18 applies to stuff like r/cigars but also r/ass...need another way to disambiguate the image host
        # Or just force the user to select a tag with a combo box with no default...
        destination = _determine_upload_service(file_record, subreddit)

        if destination in {UploadService.IMGVAULT, UploadService.REDGIFS}:
            if destination == UploadService.REDGIFS:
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
                (
                    cdn_url,
                    _new_file_type,
                ) = context.filesystem.get_publishing_url_and_type_for_file(file_record)
                file_path = await _get_file_path_or_download(
                    inner_content["info"]["file_id"],
                    cdn_url,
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
            (
                cdn_url,
                new_file_type,
            ) = context.filesystem.get_publishing_url_and_type_for_file(file_record)
            file_path = await _get_file_path_or_download(
                inner_content["info"]["file_id"],
                cdn_url,
                file_record["mime"],
            )
            if (
                new_file_type == "image"  # noqa: PLR1714
                or new_file_type == "animation"
            ):
                post_content = {**base_post_content, "image_path": str(file_path)}
            else:
                thumbnail_path = _generate_video_thumbnail(file_path)
                post_content = {
                    **base_post_content,
                    "video_path": str(file_path),
                    "thumbnail_path": str(_DEFAULT_VIDEO_THUMBNAIL_PATH)
                    if thumbnail_path is None
                    else str(thumbnail_path),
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


async def _does_flair_exist(
    flair_id: str, subreddit: praw_models.Subreddit, entity_id: str, account_name: str
):
    flair_result = await get_post_flair(subreddit, entity_id, account_name)

    if flair_result["type"] == "error":
        return False

    return any(x["flair_template_id"] == flair_id for x in flair_result["choices"])


async def _get_file_path_or_download(file_id: str, file_url: str, file_mime_type: str):
    file_info_path = pathlib.Path(f"/tmp/{file_id}.path")  # noqa: S108
    try:
        with file_info_path.open(mode="r") as file_path_info:
            matching_path_name = pathlib.Path(file_path_info.read().strip())
    except FileNotFoundError:
        pass
    else:
        return matching_path_name

    temporary_download_path = pathlib.Path(f"/tmp/{file_id}")  # noqa: S108
    resolved_mime_type = await _download_file(file_url, temporary_download_path)

    matching_path_name = temporary_download_path.rename(
        temporary_download_path.with_suffix(
            _get_extension_for_mime_type(
                resolved_mime_type if resolved_mime_type is not None else file_mime_type
            )
        )
    )

    with file_info_path.open(mode="w") as file_path_info:
        file_path_info.write(str(matching_path_name))

    return matching_path_name


def _get_extension_for_mime_type(mime_type: str):
    extension = mimetypes.guess_extension(mime_type)
    return extension if extension is not None else ""


async def _download_file(url: str, save_to_path: pathlib.Path):
    async with httpx.AsyncClient() as client, client.stream("GET", url) as r:
        r.raise_for_status()
        mime_type: str | None = r.headers.get("Content-Type", None)
        with save_to_path.open("wb") as f:
            async for chunk in r.aiter_bytes(chunk_size=8192):
                f.write(chunk)
    return mime_type


class _MediaNotFoundError(Exception):
    pass


class _RedgifsAccountNotLinkedError(Exception):
    pass


class _ThirdPartyMediaUploadFailedError(Exception):
    def __init__(self, service_name: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.service_name = service_name.capitalize()


def reschedule_post(
    context: SubmissionContext, body: NewPostPayload, *, time_in_minutes: int
):
    principal = UserIdPrincipal(body["entity_id"], body["context_id"], body["user_id"])
    context.scheduler.reschedule_post(principal, body["sort_key"], time_in_minutes * 60)


def cancel_post(context: SubmissionContext, body: NewPostPayload):
    principal = UserIdPrincipal(body["entity_id"], body["context_id"], body["user_id"])
    context.scheduler.mark_post_id_as_failed(
        principal,
        body["sort_key"],
        ["PD_SOCIAL_TOKEN_REVOKED"],
    )


def send_post_failed_alarm(
    post: DynamoStandalonePost,
    exception: Exception,
    *,
    alarm: bool = True,
    will_retry: bool = False,
):
    alert_func = send_alarm if alarm else send_alert
    alert_func(
        f"Failed to submit post with keys ({post['entity_id']}, {post['sort_key']}); will_retry: {will_retry}; exception {traceback.format_exception(None, exception, exception.__traceback__)}"
    )
