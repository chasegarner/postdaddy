from dataclasses import dataclass
from typing import Literal, TypedDict

from shared.post_model import CreatePostRequest
from shared.principal import Principal
from shared.reddit.file_metadata import RedditMetadataManager
from shared.subscription import Subscription


class _ContentPreviouslyUsedWarning(TypedDict):
    type: Literal["content-previously-used"]


@dataclass(frozen=True)
class ContentPreviouslyUsedStrategy:
    reddit_metadata_manager: RedditMetadataManager

    def check(
        self,
        principal: Principal,
        post: CreatePostRequest,
        user_subscription: Subscription | None,
    ) -> _ContentPreviouslyUsedWarning | None:
        if user_subscription is not None:
            return

        if (file_id := post["content"].get("file_id")) is None:
            return

        if not self.reddit_metadata_manager.is_file_used(principal.id, file_id):
            return

        return {"type": "content-previously-used"}


class PostWarningsPipeline:
    def __init__(self, reddit_metadata_manager: RedditMetadataManager):
        self._strategies = [ContentPreviouslyUsedStrategy(reddit_metadata_manager)]

    def run(
        self,
        principal: Principal,
        post: CreatePostRequest,
        user_subscription: Subscription | None,
    ):
        return [
            result
            for result in (
                strategy.check(principal, post, user_subscription)
                for strategy in self._strategies
            )
            if result is not None
        ]
