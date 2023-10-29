from dataclasses import dataclass
from typing import Literal, TypedDict

from shared.post_model import CreatePostRequest
from shared.principal import Principal
from shared.reddit.file_metadata import RedditMetadataManager
from shared.subscription import Subscription


class _ContentPreviouslyUsedWarning(TypedDict):
    type: Literal["global-content-previously-used"]


@dataclass(frozen=True)
class ContentPreviouslyUsedStrategy:
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        operation: Literal["create", "edit"],
        post: CreatePostRequest,
        user_subscription: Subscription | None,
    ) -> _ContentPreviouslyUsedWarning | None:
        if operation == "edit":
            # BUG: If a user changes the file while editing the post, this warning won't be raised
            return

        if user_subscription is not None:
            return

        if (file_id := post["content"].get("file_id")) is None:
            return

        if not self.reddit_metadata_manager.is_file_used(principal.id, file_id):
            return

        return {"type": "global-content-previously-used"}


class PostWarningsPipeline:
    def __init__(self, reddit_metadata_manager: RedditMetadataManager):
        self._strategies = [ContentPreviouslyUsedStrategy(reddit_metadata_manager)]

    def run(
        self,
        principal: Principal,
        operation: Literal["create", "edit"],
        post: CreatePostRequest,
        user_subscription: Subscription | None,
    ):
        return [
            result
            for result in (
                strategy.check(principal, operation, post, user_subscription)
                for strategy in self._strategies
            )
            if result is not None
        ]
