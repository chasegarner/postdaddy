from shared.events.context import RunnerContext
from shared.events.model import EventInfo, EventType
from shared.events.reddit import (
    RedditPostCreatedPayload,
    RedditPostDeletedPayload,
    RedditPostUpdatedPayload,
)
from shared.principal import SimplePrincipal
from shared.reddit.file_metadata import RedditMetadataManager


def register_event_types():
    return {
        EventType.REDDIT_POST_CREATED: handle_reddit_post_created,
        EventType.REDDIT_POST_UPDATED: handle_reddit_post_updated,
        EventType.REDDIT_POST_DELETED: handle_reddit_post_deleted,
    }


def handle_reddit_post_created(
    context: RunnerContext,
    principal_id: str,
    payload: RedditPostCreatedPayload,
    _event_info: EventInfo,
) -> bool:
    manager = RedditMetadataManager(context.content_filesystem)
    manager.handle_new_post(principal_id, payload["new_info"])
    principal = SimplePrincipal.from_id(principal_id)
    context.account_filter_tracker.increment_category_count(
        principal,
        payload["new_info"]["lifecycle"],
        payload["new_info"]["account"],
    )
    context.subreddit_filter_tracker.increment_category_count(
        principal,
        payload["new_info"]["lifecycle"],
        payload["new_info"]["subreddit"],
    )
    return True


def handle_reddit_post_updated(
    context: RunnerContext,
    principal_id: str,
    payload: RedditPostUpdatedPayload,
    _event_info: EventInfo,
) -> bool:
    manager = RedditMetadataManager(context.content_filesystem)
    manager.handle_update_post(principal_id, payload["old_info"], payload["new_info"])
    principal = SimplePrincipal.from_id(principal_id)
    if payload["old_info"]["lifecycle"] != payload["new_info"]["lifecycle"]:
        context.account_filter_tracker.decrement_category_count(
            principal,
            payload["old_info"]["lifecycle"],
            payload["old_info"]["account"],
        )
        context.account_filter_tracker.increment_category_count(
            principal,
            payload["new_info"]["lifecycle"],
            payload["new_info"]["account"],
        )
        context.subreddit_filter_tracker.decrement_category_count(
            principal,
            payload["old_info"]["lifecycle"],
            payload["old_info"]["subreddit"],
        )
        context.subreddit_filter_tracker.increment_category_count(
            principal,
            payload["new_info"]["lifecycle"],
            payload["new_info"]["subreddit"],
        )
    return True


def handle_reddit_post_deleted(
    context: RunnerContext,
    principal_id: str,
    payload: RedditPostDeletedPayload,
    _event_info: EventInfo,
) -> bool:
    manager = RedditMetadataManager(context.content_filesystem)
    manager.handle_deleted_post(principal_id, payload["old_info"])
    principal = SimplePrincipal.from_id(principal_id)
    context.account_filter_tracker.decrement_category_count(
        principal,
        payload["old_info"]["lifecycle"],
        payload["old_info"]["account"],
    )
    context.subreddit_filter_tracker.decrement_category_count(
        principal,
        payload["old_info"]["lifecycle"],
        payload["old_info"]["subreddit"],
    )
    return True
