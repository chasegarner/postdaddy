import contextlib
from datetime import datetime
from typing import Any, Optional, Union

from indexing.handlers.operations.top_listings import InfoGetter


# Known excluded: link, self
_POST_HINT_MEDIA_TYPES = frozenset(
    [
        "image",
        "rich:video",
    ]
)

_KNOWN_MEDIA_DOMAINS = frozenset(
    ["i.redd.it", "preview.redd.it", "i.imgur.com", "gfycat.com", "redgifs.com"]
)

_KNOWN_MEDIA_EXTENSIONS = frozenset(
    [
        "png",
        "jpg",
        "gif",
        "tif",
        "tiff",
        "bmp",
        "avif",
        "jpeg",
        "svg",
        "webp",
        "heic",
        "heif",
        "heifs",
        "heics",
        "mp4",
        "gifv",
        "mpeg",
        "webm",
        "mov",
        "avi",
        "mkv",
        "m4v",
    ]
)


def raw_reddit_date_getter(listing: dict[str, Any]):
    return _get_datetime_from_epoch(listing["created_utc"])


def _get_datetime_from_epoch(epoch: Union[int, float]):
    return datetime.utcfromtimestamp(int(epoch))


class BaseInfoGetter(InfoGetter[dict[str, Any]]):
    def get_author(self, item: dict[str, Any]):
        return item["author"]

    def get_subreddit(self, item: dict[str, Any]):
        return item["subreddit"]

    def get_score(self, item: dict[str, Any]):
        return item["score"]

    def get_source(self, item: dict[str, Any]):
        return transform_source_if_necessary(item)

    def get_permalink(self, item: dict[str, Any]):
        return item["permalink"]

    def get_nsfw(self, item: dict[str, Any]):
        return item["over_18"]

    def get_media(self, item: dict[str, Any]):
        return is_media(item)


class SubredditInfoGetter(BaseInfoGetter):
    def get_title(self, item: dict[str, Any]):
        title: str = item["title"]
        title = title.replace("&amp;", "&")
        return title

    def get_comment_count(self, item: dict[str, Any]):
        return item["num_comments"]


class CommentInfoGetter(BaseInfoGetter):
    def get_title(self, item: dict[str, Any]):
        title: str = item["body"]
        title = title.replace("&amp;", "&")
        return title

    # TODO: Idk if this field works for comments, so just return 0 for now
    def get_comment_count(self, item: dict[str, Any]):
        return 0


def is_media(submission: dict[str, Any]):
    # Eliminate text posts
    if submission["is_self"]:
        return False

    # Look at the precomputed hint, if one exists
    try:
        post_hint = submission["post_hint"]
    except KeyError:
        pass
    else:
        if post_hint in _POST_HINT_MEDIA_TYPES:
            return True

    # Check known media domains that don't necessarily show the file extension
    try:
        domain = submission["domain"]
    except KeyError:
        pass
    else:
        if domain in _KNOWN_MEDIA_DOMAINS:
            return True

    try:
        url: str = submission["url_overridden_by_dest"]
    except KeyError:
        return False

    # Finally, check the file extension as a last effort
    last_part = url.split("/")[-1]
    without_queries = last_part.split("?")[0]
    end_path = without_queries.rsplit(".", maxsplit=1)

    if len(end_path) < 2:
        return False

    return end_path[-1] in _KNOWN_MEDIA_EXTENSIONS


def transform_source_if_necessary(submission: dict[str, Any]):
    source: Optional[str] = submission.get(
        "url_overridden_by_dest", submission.get("url", None)
    )

    if not source:
        return None

    if source and source.startswith("https://i.redd.it/") and source.endswith(".gif"):
        with contextlib.suppress(AttributeError, KeyError, IndexError):
            source = submission["preview"]["images"][0]["variants"]["mp4"]["source"][
                "url"
            ]
            if source:
                source = source.replace("&amp;", "&")

    return source
