from typing import Literal, ReadOnly, TypedDict

from shared.events.model import EventCore, EventType
from shared.post_model import LifecycleStatus


class PostInstance(TypedDict):
    scheduled_date: ReadOnly[str | None]
    subreddit: ReadOnly[str]
    account: ReadOnly[str]
    post_id: ReadOnly[str]
    lifecycle: ReadOnly[LifecycleStatus]


class PostInfo(PostInstance):
    file_id: ReadOnly[str | None]


class RedditPostCreatedPayload(TypedDict):
    new_info: ReadOnly[PostInfo]


class RedditPostCreatedEvent(
    EventCore[RedditPostCreatedPayload, Literal[EventType.REDDIT_POST_CREATED]]
):
    pass


class RedditPostUpdatedPayload(TypedDict):
    new_info: ReadOnly[PostInfo]
    old_info: ReadOnly[PostInfo]


class RedditPostUpdatedEvent(
    EventCore[RedditPostUpdatedPayload, Literal[EventType.REDDIT_POST_UPDATED]]
):
    pass


class RedditPostDeletedPayload(TypedDict):
    old_info: ReadOnly[PostInfo]


class RedditPostDeletedEvent(
    EventCore[RedditPostDeletedPayload, Literal[EventType.REDDIT_POST_DELETED]]
):
    pass
