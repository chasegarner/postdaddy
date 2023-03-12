from typing import Literal

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType
from shared.post_model import LifecycleStatus


class PostInstance(TypedDict):
    scheduled_date: str | None
    content_id: str | None
    subreddit: str
    account: str
    post_id: str
    lifecycle: LifecycleStatus


class PostInfo(PostInstance):
    file_id: str | None


class RedditPostCreatedPayload(TypedDict):
    new_info: PostInfo


class RedditPostCreatedEvent(
    EventCore[RedditPostCreatedPayload, Literal[EventType.REDDIT_POST_CREATED]]
):
    pass


class RedditPostUpdatedPayload(TypedDict):
    new_info: PostInfo
    old_info: PostInfo


class RedditPostUpdatedEvent(
    EventCore[RedditPostUpdatedPayload, Literal[EventType.REDDIT_POST_UPDATED]]
):
    pass


class RedditPostDeletedPayload(TypedDict):
    old_info: PostInfo


class RedditPostDeletedEvent(
    EventCore[RedditPostDeletedPayload, Literal[EventType.REDDIT_POST_DELETED]]
):
    pass
