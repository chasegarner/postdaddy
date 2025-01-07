import abc
from decimal import Decimal
from typing import Generic, ReadOnly, TypedDict, TypeVar

T = TypeVar("T")


class TitleInfo(TypedDict):
    title: ReadOnly[str]
    author: ReadOnly[str]
    subreddit: ReadOnly[str]
    score: ReadOnly[int | Decimal]
    permalink: ReadOnly[str]
    nsfw: ReadOnly[bool]
    media: ReadOnly[bool]
    src: ReadOnly[str | None]
    comment_count: ReadOnly[int]


class InfoGetter(Generic[T], metaclass=abc.ABCMeta):
    @abc.abstractmethod
    def get_title(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_author(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_subreddit(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_score(self, item: T) -> int:
        raise NotImplementedError

    @abc.abstractmethod
    def get_source(self, item: T) -> str | None:
        raise NotImplementedError

    @abc.abstractmethod
    def get_permalink(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_nsfw(self, item: T) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def get_media(self, item: T) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def get_comment_count(self, item: T) -> int:
        raise NotImplementedError


class TopTitleBuilder(Generic[T]):
    def __init__(self, info_getter: InfoGetter[T]):
        self._all_titles: list[TitleInfo] = []
        self._info_getter = info_getter

    def get_listings(self, limit: int | None = None):
        if limit is None or limit > len(self._all_titles):
            return self._all_titles
        return self._all_titles[:limit]

    def add_listing(self, listing: T):
        title_info: TitleInfo = {
            "title": self._info_getter.get_title(listing),
            "author": self._info_getter.get_author(listing),
            "subreddit": self._info_getter.get_subreddit(listing),
            "score": self._info_getter.get_score(listing),
            "permalink": self._info_getter.get_permalink(listing),
            "nsfw": self._info_getter.get_nsfw(listing),
            "src": self._info_getter.get_source(listing),
            "media": self._info_getter.get_media(listing),
            "comment_count": self._info_getter.get_comment_count(listing),
        }
        self._all_titles.append(title_info)
