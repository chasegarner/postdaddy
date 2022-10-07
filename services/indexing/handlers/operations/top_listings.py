import abc
from typing import Generic, Optional, TypeVar, TypedDict


T = TypeVar("T")


class TitleInfo(TypedDict):
    title: str
    author: str
    subreddit: str
    score: int
    permalink: str
    nsfw: bool
    src: Optional[str]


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
    def get_source(self, item: T) -> Optional[str]:
        raise NotImplementedError

    @abc.abstractmethod
    def get_permalink(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_nsfw(self, item: T) -> bool:
        raise NotImplementedError


class TopTitleBuilder(Generic[T]):
    def __init__(self, info_getter: InfoGetter[T]):
        self._all_titles: list[TitleInfo] = []
        self._info_getter = info_getter

    def get_listings(self, limit: int):
        if limit > len(self._all_titles):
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
        }
        self._all_titles.append(title_info)
