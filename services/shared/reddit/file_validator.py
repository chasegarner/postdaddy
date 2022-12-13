from typing import Optional, TypedDict, cast

from shared.content.filesystem import ContentFilesystem
from shared.principal import Principal


class _PostRecord(TypedDict):
    date: str
    post_id: str


class RedditFileMetadata(TypedDict):
    posted_keys: set[str]  # For quick membership checking: subreddit:account
    posted_to: dict[str, _PostRecord]
    scheduled_to: dict[str, _PostRecord]
    last_posted: str


def was_posted_before(
    principal: Principal,
    filesystem: ContentFilesystem,
    file_id: str,
    subreddit: str,
    account: str,
):
    # TODO: Call this function during the post validation stage and prompt the user if they want to post it again
    metadata = cast(
        Optional[RedditFileMetadata],
        filesystem.get_file_metadata(principal, file_id, "reddit"),
    )

    # Check both scheduled and posted posts

    if not metadata:
        return False


def has_scheduled_posts(
    principal: Principal, filesystem: ContentFilesystem, file_id: str
):
    # TODO: Before deleting a file, use this function to ensure that there are no pending scheduled posts using it.
    pass


def mark_as_posted():
    # TODO: Call (maybe async) when the Posting service successfully posts to Reddit. This should remove from "scheduled_to"
    # and add to "posted_to"
    pass


def mark_as_scheduled():
    # TODO: Call (maybe async, either via the usage manager or event runner) when a post is scheduled. This should add
    # relevant info to the "scheduled_to" field
    pass
