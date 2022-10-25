import contextlib
from datetime import datetime
from typing import Any, Optional, Union

from indexing.handlers.operations.top_listings import InfoGetter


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
        source: Optional[str] = item.get("url_overridden_by_dest", None)
        if (
            source
            and source.startswith("https://i.redd.it/")
            and source.endswith(".gif")
        ):
            with contextlib.suppress(AttributeError, KeyError, IndexError):
                source = item["preview"]["images"][0]["variants"]["mp4"]["source"][
                    "url"
                ]
                if source:
                    source = source.replace("&amp;", "&")
        return source

    def get_permalink(self, item: dict[str, Any]):
        return item["permalink"]

    def get_nsfw(self, item: dict[str, Any]):
        return item["over_18"]


class SubredditInfoGetter(BaseInfoGetter):
    def get_title(self, item: dict[str, Any]):
        title: str = item["title"]
        title = title.replace("&amp;", "&")
        return title


class CommentInfoGetter(BaseInfoGetter):
    def get_title(self, item: dict[str, Any]):
        title: str = item["body"]
        title = title.replace("&amp;", "&")
        return title
