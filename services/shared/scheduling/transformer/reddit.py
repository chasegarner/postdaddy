from typing import Any, Final, cast

from shared.content.filesystem import UploadcareUrlGetter
from shared.post_model import LifecycleStatus
from shared.reddit.post_model import (
    CompletedRedditPost,
    CompletedUserVisibleRedditPost,
    RedditPost,
    UserVisibleRedditPost,
    UserVisibleRedditPostContent,
)
from shared.scheduling.shared import encode_post_id

_media_url_resolver: Final = UploadcareUrlGetter()


def make_user_visible_post(post: RedditPost) -> UserVisibleRedditPost:
    user_visible_post_content = _make_user_visible_post_content(post)
    if post["lifecycle"] == LifecycleStatus.SCHEDULED:
        return {
            "service": "reddit",
            "id": encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.SCHEDULED,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
        }
    elif post["lifecycle"] == LifecycleStatus.ATTENTION:
        return {
            "service": "reddit",
            "id": encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.ATTENTION,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
            "date_attempted": post["fire_date"],
            "failure_codes": post["failure_codes"],
        }
    elif post["lifecycle"] == LifecycleStatus.COMPLETED:
        return _make_user_visible_completed_post(post)
    else:
        return {
            "service": "reddit",
            "id": encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.DRAFT,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
        }


def _make_user_visible_completed_post(
    post: CompletedRedditPost,
) -> CompletedUserVisibleRedditPost:
    post_id = encode_post_id(post)
    return {
        "service": "reddit",
        "id": post_id,
        "content": _make_user_visible_post_content(post),
        "date_created": post["date_created"],
        "date_updated": post["date_updated"],
        "date_scheduled": post["scheduled_date"],
        "date_posted": post.get("posted_date") or post["fire_date"],
        "status": cast(Any, post["status"]),
        "lifecycle": LifecycleStatus.COMPLETED,
        "deletion_options": post["deletion_options"],
        "account": post["content"]["account"],
        "link": cast(str, post["url"]),
        "caveats": post["caveats"],
        "score": post["analytics"]["score"],
        "comments": post["analytics"]["comment_count"],
        "last_refreshed": post["analytics"]["last_refreshed"],
        "deleted": post["analytics"]["deleted"],
        "deletion_cause": post["analytics"]["deletion_cause"],
        "upload": post["upload"],
    }


def _make_user_visible_post_content(post: RedditPost):
    # TODO: This is dangerous because it overrides type-checking
    post_content = post["content"]
    if post_content["body"]["type"] == "media":
        url = _media_url_resolver.get_preview_url(
            post_content["body"]["info"]["file_id"],
            post_content["body"]["info"]["transforms"],
            post_content["body"]["info"]["file_type"],
        )
        user_visible_post_content = {
            **post_content,
            "body": {
                "type": "media",
                "info": {
                    "url": url,
                    "file_id": post_content["body"]["info"]["file_id"],
                    "file_type": post_content["body"]["info"]["file_type"],
                    "mime_type": post_content["body"]["info"]["mime_type"],
                },
            },
        }
    else:
        user_visible_post_content = post_content
    return cast(UserVisibleRedditPostContent, user_visible_post_content)
