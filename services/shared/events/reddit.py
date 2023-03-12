from typing import Literal, Optional

from typing_extensions import TypedDict

from shared.events.model import EventCore, EventType
from shared.post_model import LifecycleStatus


class PostInstance(TypedDict):
    scheduled_date: Optional[str]
    content_id: Optional[str]
    subreddit: str
    account: str
    post_id: str
    lifecycle: LifecycleStatus


class PostInfo(PostInstance):
    file_id: Optional[str]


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
