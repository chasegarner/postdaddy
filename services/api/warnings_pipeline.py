from dataclasses import dataclass
import logging
from typing import Literal, TypedDict

from shared.content.filesystem import ContentFilesystem, FileRecord
from shared.principal import Principal
from shared.reddit.authorization import (
    NonExistentConnectionError,
    RedditConnectionsAccessor,
)
from shared.reddit.file_metadata import RedditMetadataManager
from shared.reddit.post_model import (
    CreateRedditPostRequest,
    RedditMediaUploadDestination,
    UserVisibleRedditPost,
)
from shared.scheduler import PostScheduler
from shared.subscription import Subscription

logger = logging.getLogger(__name__)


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


@dataclass(frozen=True)
class ContentPreviouslyUsedStrategy:
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        *,
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _ContentPreviouslyUsedWarning | None:
        # If the user is subscribed, clean links is enabled, so they don't have
        # to worry about this.
        if subscription is not None:
            return None

        # This rule only applies to media posts.
        if (file_id := new_post["content"].get("file_id")) is None:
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
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _ContentPreviouslyScheduledToSubredditWarning | None:
        # This rule only applies to media posts.
        if (file_id := new_post["content"].get("file_id")) is None:
            return None

        is_same_file = _is_file_the_same(new_post, existing_post)

        matching_posts_for_subreddit = (
            self.reddit_metadata_manager.get_all_file_post_instances_for_subreddit(
                principal.id, file_id, new_post["content"]["subreddit"]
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
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None,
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
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _NoRedgifsAccountLinkedToRedditAccountWarning | None:
        if new_file_info is None:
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
class PostScheduledWithin24HoursInTheSameSubredditStrategy:
    post_scheduler: PostScheduler

    def check(
        self,
        principal: Principal,
        *,
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None,
        subscription: Subscription | None,
        new_file_info: FileRecord | None,
        media_destination: RedditMediaUploadDestination | None,
    ) -> _PostScheduledWithin24HoursInTheSameSubredditWarning | None:
        posts = self.post_scheduler.get_scheduled_posts_for_account_and_subreddit_in_bidirectional_24_hour_window(
            principal,
            new_post["account"],
            new_post["content"]["subreddit"],
            new_post["scheduled_date"],
        )

        if existing_post:
            posts = [post for post in posts if f"s{post['id']}" != existing_post["id"]]

        if len(posts) < 1:
            return None

        return {"type": "post-scheduled-within-24-hours-in-the-same-subreddit"}


class PostWarningsPipeline:
    def __init__(
        self,
        *,
        content_filesystem: ContentFilesystem,
        reddit_connections_accessor: RedditConnectionsAccessor,
        reddit_post_scheduler: PostScheduler,
        reddit_metadata_manager: RedditMetadataManager,
    ):
        self._content_filesystem = content_filesystem
        self._strategies = [
            ContentPreviouslyUsedStrategy(reddit_metadata_manager),
            ContentPreviouslyPostedToSubredditStrategy(reddit_metadata_manager),
            VideoTooLongForRedgifsStrategy(),
            NoRedgifsAccountLinkedToRedditAccountStrategy(reddit_connections_accessor),
            PostScheduledWithin24HoursInTheSameSubredditStrategy(reddit_post_scheduler),
        ]

    def run(
        self,
        principal: Principal,
        *,
        new_post: CreateRedditPostRequest,
        existing_post: UserVisibleRedditPost | None = None,
        subscription: Subscription | None,
        media_destination: RedditMediaUploadDestination | None,
    ):
        # We retrieve the file data here to avoid re-requesting it in different
        # warning strategies.
        if (file_id := new_post["content"].get("file_id")) is not None:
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


def _is_file_the_same(
    new_post: CreateRedditPostRequest,
    existing_post: UserVisibleRedditPost | None,
):
    if (
        existing_post is not None
        and existing_post["content"]["body"]["type"] == "media"
    ):
        new_file_id = new_post["content"].get("file_id")
        old_file_id = existing_post["content"]["body"]["info"]["file_id"]
        if new_file_id is not None and new_file_id == old_file_id:
            return True

    return False
