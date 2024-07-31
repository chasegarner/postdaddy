from dataclasses import dataclass
import logging
from typing import Literal, TypedDict, cast

from shared.content.filesystem import ContentFilesystem, FileRecord
from shared.principal import Principal
from shared.reddit.authorization import (
    AuthorizedRedditSession,
    NonExistentConnectionError,
    RedditConnectionsAccessor,
)
from shared.reddit.destination import determine_reddit_media_upload_service
from shared.reddit.file_metadata import RedditMetadataManager
from shared.reddit.post_model import RedditMediaUploadDestination, RedditPost
from shared.reddit.scheduler import RedditScheduler
from shared.reddit.validator import RedditContentValidator
from shared.reddit.validator_model import SubredditContentRules, SubredditSpecificRules
from shared.subscription import Subscription

logger = logging.getLogger(__name__)


class BulkPost(TypedDict):
    subreddit: str
    scheduled_date: str


class _ContentPreviouslyUsedWarning(TypedDict):
    type: Literal["global-content-previously-used"]
    filename: str | None
    post_count: int


class _ContentPreviouslyScheduledToSubredditWarning(TypedDict):
    type: Literal["content-previously-scheduled-to-same-subreddit"]
    filename: str | None


class _VideoTooLongForRedgifsWarning(TypedDict):
    type: Literal["video-too-long-for-redgifs"]
    filename: str
    duration: int


class _NoRedgifsAccountLinkedToRedditAccountWarning(TypedDict):
    type: Literal["no-redgifs-account-linked-to-reddit-account"]
    filename: str


class _PostScheduledWithin24HoursInTheSameSubredditWarning(TypedDict):
    type: Literal["post-scheduled-within-24-hours-in-the-same-subreddit"]


class _VideoTypeNotSupportedByImgvaultWarning(TypedDict):
    type: Literal["video-type-not-supported-by-imgvault"]
    filename: str


PostWarning = (
    _ContentPreviouslyUsedWarning
    | _ContentPreviouslyScheduledToSubredditWarning
    | _VideoTooLongForRedgifsWarning
    | _NoRedgifsAccountLinkedToRedditAccountWarning
    | _PostScheduledWithin24HoursInTheSameSubredditWarning
    | _VideoTypeNotSupportedByImgvaultWarning
)


class NewPostWarningInfo(TypedDict):
    subreddit: str
    account: str | None
    file_id: str | None
    scheduled_date: str | None


@dataclass(frozen=True)
class ContentPreviouslyUsedStrategy:
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _ContentPreviouslyUsedWarning | None:
        # If the user is subscribed, clean links is enabled, so they don't have
        # to worry about this.
        if subscription is not None:
            return None

        # This rule only applies to media posts.
        if (file_id := new_post["file_id"]) is None:
            return None

        is_same_file = _is_file_the_same(new_post, existing_post)

        usage_count = self.reddit_metadata_manager.get_file_usage_count(
            principal.id, file_id
        )

        if is_same_file and usage_count <= 1:
            return None

        if usage_count <= 0:
            return None

        return {
            "type": "global-content-previously-used",
            "filename": new_file_info["filename"] if new_file_info else None,
            "post_count": usage_count - 1 if is_same_file else usage_count,
        }


@dataclass(frozen=True)
class ContentPreviouslyPostedToSubredditStrategy:
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _ContentPreviouslyScheduledToSubredditWarning | None:
        # This rule only applies to media posts.
        if (file_id := new_post["file_id"]) is None:
            return None

        is_same_file = _is_file_the_same(new_post, existing_post)

        matching_posts_for_subreddit = (
            self.reddit_metadata_manager.get_all_file_post_instances_for_subreddit(
                principal.id, file_id, new_post["subreddit"]
            )
        )

        # Even if the file is the same in an edited post, we want to make
        # sure the user is warned if another post slipped through the cracks.
        if (is_same_file and len(matching_posts_for_subreddit) <= 1) or len(
            matching_posts_for_subreddit
        ) <= 0:
            return None

        return {
            "type": "content-previously-scheduled-to-same-subreddit",
            "filename": new_file_info["filename"] if new_file_info else None,
        }


@dataclass(frozen=True)
class VideoTooLongForRedgifsStrategy:
    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _VideoTooLongForRedgifsWarning | None:
        # This rule only applies to media posts.
        if new_file_info is None:
            return None

        if new_file_info["type"] != "video":
            return None

        if media_destination != RedditMediaUploadDestination.REDGIFS:
            return None

        duration_in_seconds = new_file_info["video"]["duration"] // 1000

        if duration_in_seconds <= 60:
            return None

        return {
            "type": "video-too-long-for-redgifs",
            "filename": new_file_info["filename"],
            "duration": int(duration_in_seconds),
        }


@dataclass(frozen=True)
class NoRedgifsAccountLinkedToRedditAccountStrategy:
    reddit_connections_accessor: RedditConnectionsAccessor

    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _NoRedgifsAccountLinkedToRedditAccountWarning | None:
        if new_file_info is None:
            return None

        if new_post["account"] is None:
            return None

        if media_destination != RedditMediaUploadDestination.REDGIFS:
            return None

        try:
            reddit_account_settings = (
                self.reddit_connections_accessor.get_account_settings(
                    principal.entity_id, new_post["account"]
                )
            )
        except NonExistentConnectionError:
            logger.error(
                "Could not look up settings for Reddit account %s (entity: %s); account is not linked to PostDaddy",
                new_post["account"],
                principal.entity_id,
            )
            return None

        if reddit_account_settings["redgifs_account"] is not None:
            return None

        return {
            "type": "no-redgifs-account-linked-to-reddit-account",
            "filename": new_file_info["filename"],
        }


@dataclass(frozen=True)
class VideoTypeNotSupportedByImgvaultStrategy:
    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _VideoTypeNotSupportedByImgvaultWarning | None:
        # This rule only applies to media posts.
        if new_file_info is None:
            return None

        if new_file_info["type"] != "video":
            return None

        if media_destination != RedditMediaUploadDestination.IMGVAULT:
            return None

        if new_file_info["mime"].lower() != "video/quicktime":
            return None

        return {
            "type": "video-type-not-supported-by-imgvault",
            "filename": new_file_info["filename"],
        }


@dataclass(frozen=True)
class PostScheduledWithin24HoursInTheSameSubredditStrategy:
    post_scheduler: RedditScheduler

    def check(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _PostScheduledWithin24HoursInTheSameSubredditWarning | None:
        if new_post["account"] is None or new_post["scheduled_date"] is None:
            return None
        posts = self.post_scheduler.get_scheduled_posts_for_account_and_subreddit_in_bidirectional_24_hour_window(
            principal,
            new_post["account"],
            new_post["subreddit"],
            new_post["scheduled_date"],
        )

        if existing_post:
            posts = [post for post in posts if post["id"] != existing_post["id"]]

        if len(posts) < 1:
            return None

        return {"type": "post-scheduled-within-24-hours-in-the-same-subreddit"}


class PostWarningsPipeline:
    def __init__(
        self,
        *,
        content_filesystem: ContentFilesystem,
        reddit_connections_accessor: RedditConnectionsAccessor,
        reddit_post_scheduler: RedditScheduler,
        reddit_metadata_manager: RedditMetadataManager,
        reddit_validator: RedditContentValidator,
    ):
        self._content_filesystem = content_filesystem
        self._reddit_validator = reddit_validator

        content_previously_used_strategy = ContentPreviouslyUsedStrategy(
            reddit_metadata_manager
        )
        content_previously_posted_to_subreddit_strategy = (
            ContentPreviouslyPostedToSubredditStrategy(reddit_metadata_manager)
        )
        video_too_long_for_redgifs_strategy = VideoTooLongForRedgifsStrategy()
        no_redgifs_account_linked_to_reddit_account_strategy = (
            NoRedgifsAccountLinkedToRedditAccountStrategy(reddit_connections_accessor)
        )
        post_scheduled_within_24_hours_in_the_same_subreddit_strategy = (
            PostScheduledWithin24HoursInTheSameSubredditStrategy(reddit_post_scheduler)
        )
        video_type_not_supported_by_imgvault_strategy = (
            VideoTypeNotSupportedByImgvaultStrategy()
        )

        self._strategies = [
            content_previously_used_strategy,
            content_previously_posted_to_subreddit_strategy,
            video_too_long_for_redgifs_strategy,
            no_redgifs_account_linked_to_reddit_account_strategy,
            post_scheduled_within_24_hours_in_the_same_subreddit_strategy,
            video_type_not_supported_by_imgvault_strategy,
        ]
        self._strategies_per_field = {
            "file_id": [
                content_previously_posted_to_subreddit_strategy,
                video_too_long_for_redgifs_strategy,
                no_redgifs_account_linked_to_reddit_account_strategy,
                video_type_not_supported_by_imgvault_strategy,
            ],
            "scheduled_date": [
                post_scheduled_within_24_hours_in_the_same_subreddit_strategy,
            ],
        }

    def run_after_validation(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None = None,
        subscription: Subscription | None,
        media_destination: RedditMediaUploadDestination | None,
    ):
        # We retrieve the file data here to avoid re-requesting it in different
        # warning strategies.
        if (file_id := new_post["file_id"]) is not None:
            file_info = self._content_filesystem.get_file_info(principal.id, file_id)
        else:
            file_info = None

        return [
            result
            for result in (
                strategy.check(
                    principal,
                    new_post=new_post,
                    existing_post=existing_post,
                    subscription=subscription,
                    new_file_info=file_info,
                    media_destination=media_destination,
                )
                for strategy in self._strategies
            )
            if result is not None
        ]

    def run(
        self,
        principal: Principal,
        *,
        new_post: NewPostWarningInfo,
        existing_post: RedditPost | None = None,
        subscription: Subscription | None,
        session: AuthorizedRedditSession,
    ):
        # We retrieve the file data here to avoid re-requesting it in different
        # warning strategies.
        if (file_id := new_post["file_id"]) is not None:
            file_info = self._content_filesystem.get_file_info(principal.id, file_id)
        else:
            file_info = None

        media_destination = self._get_subreddit_media_destination(
            new_post,
            file_info,
            session,
        )

        results = {
            field_name: [
                result
                for result in (
                    strategy.check(
                        principal,
                        new_post=new_post,
                        existing_post=existing_post,
                        subscription=subscription,
                        new_file_info=file_info,
                        media_destination=media_destination,
                    )
                    for strategy in field_strategies
                )
                if result is not None
            ]
            for field_name, field_strategies in self._strategies_per_field.items()
        }

        warnings_per_field = {
            field_name: warnings
            for field_name, warnings in results.items()
            if len(warnings) > 0
        }
        warning_count = 0

        for warnings in warnings_per_field.values():
            for _ in warnings:
                warning_count += 1

        return {"count": warning_count, "fields": warnings_per_field}

    def run_bulk(
        self,
        principal: Principal,
        *,
        account: str | None,
        file_id: str | None,
        new_posts: list[BulkPost],
        subscription: Subscription | None,
        session: AuthorizedRedditSession,
    ):
        if file_id is not None:
            file_info = self._content_filesystem.get_file_info(principal.id, file_id)
        else:
            file_info = None

        results: dict[str, list[PostWarning]] = {}

        for post in new_posts:
            full_post_info: NewPostWarningInfo = {
                "account": account,
                "file_id": file_id,
                "scheduled_date": post["scheduled_date"],
                "subreddit": post["subreddit"],
            }

            media_destination = self._get_subreddit_media_destination(
                full_post_info,
                file_info,
                session,
            )

            result = [
                result
                for result in (
                    strategy.check(
                        principal,
                        new_post=full_post_info,
                        existing_post=None,
                        subscription=subscription,
                        new_file_info=file_info,
                        media_destination=media_destination,
                    )
                    for strategy in self._strategies
                )
                if result is not None
            ]

            results[post["subreddit"].lower()] = result

        return results

    def _get_subreddit_media_destination(
        self,
        post: NewPostWarningInfo,
        file_record: FileRecord | None,
        session: AuthorizedRedditSession,
    ):
        if file_record is None:
            return None

        fetched_metadata = self._reddit_validator.provide_metadata(
            post["subreddit"], session
        )

        if fetched_metadata["code"] is not None:
            return None

        subreddit_rules = cast(SubredditSpecificRules, fetched_metadata["rules"])

        subreddit_content_rules: SubredditContentRules = {
            "nsfw": subreddit_rules["nsfw"],
            "allows_images": subreddit_rules["images_enabled"],
            "allow_videos": subreddit_rules["videos_enabled"],
            "allows_gifs": subreddit_rules["gifs_enabled"],
        }

        return determine_reddit_media_upload_service(
            file_record["type"],
            file_record["classification"],
            subreddit_nsfw=subreddit_content_rules["nsfw"],
            subreddit_allows_images=subreddit_content_rules["allows_images"],
            subreddit_allows_gifs=subreddit_content_rules["allows_gifs"],
            subreddit_allows_videos=subreddit_content_rules["allow_videos"],
        )


def _is_file_the_same(
    new_post: NewPostWarningInfo,
    existing_post: RedditPost | None,
):
    if (
        existing_post is not None
        and existing_post["content"]["body"]["type"] == "media"
    ):
        new_file_id = new_post["file_id"]
        old_file_id = existing_post["content"]["body"]["info"]["file_id"]
        if new_file_id is not None and new_file_id == old_file_id:
            return True

    return False
