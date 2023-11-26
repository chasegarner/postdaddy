from dataclasses import dataclass
from typing import Literal, TypedDict

from shared.content.filesystem import ContentFilesystem
from shared.post_model import CreatePostRequest, UserVisiblePost
from shared.principal import Principal
from shared.reddit.file_metadata import RedditMetadataManager
from shared.subscription import Subscription


class _ContentPreviouslyUsedWarning(TypedDict):
    type: Literal["global-content-previously-used"]
    filename: str | None
    post_count: int


@dataclass(frozen=True)
class ContentPreviouslyUsedStrategy:
    content_filesystem: ContentFilesystem
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        *,
        new_post: CreatePostRequest,
        existing_post: UserVisiblePost | None,
        subscription: Subscription | None,
    ) -> _ContentPreviouslyUsedWarning | None:
        if subscription is not None:
            return None

        if (file_id := new_post["content"].get("file_id")) is None:
            return None

        if (
            existing_post is not None
            and existing_post["content"]["body"]["type"] == "media"
        ):
            new_file_id = new_post["content"].get("file_id")
            old_file_id = existing_post["content"]["body"]["info"]["file_id"]
            if new_file_id is not None and new_file_id == old_file_id:
                return None

        usage_count = self.reddit_metadata_manager.get_file_usage_count(
            principal.id, file_id
        )

        if usage_count <= 0:
            return None

        file_info = self.content_filesystem.get_file_info(principal.id, file_id)

        filename = file_info["filename"] if file_info else None

        return {
            "type": "global-content-previously-used",
            "filename": filename,
            "post_count": usage_count,
        }


class PostWarningsPipeline:
    def __init__(
        self,
        *,
        content_filesystem: ContentFilesystem,
        reddit_metadata_manager: RedditMetadataManager,
    ):
        self._strategies = [
            ContentPreviouslyUsedStrategy(content_filesystem, reddit_metadata_manager)
        ]

    def run(
        self,
        principal: Principal,
        *,
        new_post: CreatePostRequest,
        existing_post: UserVisiblePost | None = None,
        subscription: Subscription | None,
    ):
        return [
            result
            for result in (
                strategy.check(
                    principal,
                    new_post=new_post,
                    existing_post=existing_post,
                    subscription=subscription,
                )
                for strategy in self._strategies
            )
            if result is not None
        ]
