import contextlib
from typing import Any, Optional, TypedDict


class TitleInfo(TypedDict):
    title: str
    author: str
    score: int
    permalink: str
    nsfw: bool
    src: Optional[str]


class TopTitleBuilder:
    def __init__(self):
        self._all_titles: list[TitleInfo] = []

    def get_listings(self, limit: int):
        if limit > len(self._all_titles):
            return self._all_titles
        return self._all_titles[:limit]

    def add_listing(self, listing: dict[str, Any]):
        source: Optional[str] = listing.get("url_overridden_by_dest", None)
        if (
            source
            and source.startswith("https://i.redd.it/")
            and source.endswith(".gif")
        ):
            with contextlib.suppress(AttributeError, KeyError, IndexError):
                source = listing["preview"]["images"][0]["variants"]["mp4"]["source"][
                    "url"
                ]
                if source:
                    source = source.replace("&amp;", "&")
        title_info: TitleInfo = {
            "title": listing["title"],
            "author": listing["author"],
            "score": listing["score"],
            "permalink": listing["permalink"],
            "nsfw": listing.get("over_18", False),
            "src": source,
        }
        self._all_titles.append(title_info)
