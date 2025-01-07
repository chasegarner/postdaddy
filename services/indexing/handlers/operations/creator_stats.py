import abc
from typing import Final, Generic, ReadOnly, TypedDict, TypeVar

T = TypeVar("T")


class CreatorStats(TypedDict):
    author: ReadOnly[str]
    total_score: int  # Whitelisted (accumulator)
    total_posts: int  # Whitelisted
    post_ranks: ReadOnly[list[int]]
    has_assigned_flair: bool  # Whitelisted
    verified: bool  # Whitelisted
    nsfw: bool  # Whitelisted


class TopCreatorData(TypedDict):
    author: ReadOnly[str]
    score: ReadOnly[int]
    nsfw: ReadOnly[bool]


class ConsistentCreatorData(TypedDict):
    author: ReadOnly[str]
    total_posts: ReadOnly[int]
    nsfw: ReadOnly[bool]


class CreatorInfoGetter(Generic[T], metaclass=abc.ABCMeta):
    @abc.abstractmethod
    def get_author(self, item: T) -> str:
        raise NotImplementedError

    @abc.abstractmethod
    def get_score(self, item: T) -> int:
        raise NotImplementedError

    @abc.abstractmethod
    def get_flair_text(self, item: T) -> str | None:
        raise NotImplementedError

    @abc.abstractmethod
    def get_nsfw(self, item: T) -> bool:
        raise NotImplementedError


class CreatorStatisticsPerSubreddit(Generic[T]):
    def __init__(self, info_getter: CreatorInfoGetter[T]):
        self._info_getter = info_getter
        self._raw_stats: dict[str, CreatorStats] = {}
        self._users_with_flair_count = 0
        self._users_with_verified_count = 0

    @property
    def number_of_users_with_flair(self):
        return self._users_with_flair_count

    @property
    def number_of_users_with_verified_flair(self):
        return self._users_with_verified_count

    @property
    def creators_by_score(self) -> list[TopCreatorData]:
        return [
            {"author": x["author"], "score": x["total_score"], "nsfw": x["nsfw"]}
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_score"],
                reverse=True,
            )
            if x["author"] != "[deleted]"
        ]

    @property
    def creators_by_frequency(self) -> list[ConsistentCreatorData]:
        return [
            {"author": x["author"], "total_posts": x["total_posts"], "nsfw": x["nsfw"]}
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_posts"],
                reverse=True,
            )
            if x["author"] != "[deleted]"
        ]

    def add_post(self, post: T, rank: int):
        author = self._info_getter.get_author(post)
        if author not in self._raw_stats:
            self._raw_stats[author] = {
                "author": author,
                "total_score": 0,
                "total_posts": 0,
                "post_ranks": [],
                "verified": False,
                "has_assigned_flair": False,
                "nsfw": False,
            }
        stats = self._raw_stats[author]
        stats["total_score"] += self._info_getter.get_score(post)
        stats["total_posts"] += 1
        stats["post_ranks"].append(rank)
        user_flair = self._info_getter.get_flair_text(post)
        if user_flair is not None:
            stats["has_assigned_flair"] = True
            self._users_with_flair_count += 1
            if _is_likely_verification_flair(user_flair):
                self._users_with_verified_count += 1
                stats["verified"] = True
        if self._info_getter.get_nsfw(post):
            stats["nsfw"] = True


_KNOWN_LIKELY_VERIFICATION_FLAIR: Final = frozenset(["ver", "vreq", "."])


def _is_likely_verification_flair(flair_text: str):
    flair_text = flair_text.lower()
    if "verified" in flair_text or "approved" in flair_text:
        return True
    return flair_text in _KNOWN_LIKELY_VERIFICATION_FLAIR
