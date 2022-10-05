from typing import Any, TypedDict


class CreatorStats(TypedDict):
    author: str
    total_score: int
    total_posts: int
    post_ranks: list[int]
    has_assigned_flair: bool
    verified: bool


class TopCreatorData(TypedDict):
    author: str
    score: int


class ConsistentCreatorData(TypedDict):
    author: str
    total_posts: int


class CreatorStatisticsPerSubreddit:
    def __init__(self):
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
            {
                "author": x["author"],
                "score": x["total_score"],
            }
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
            {"author": x["author"], "total_posts": x["total_posts"]}
            for x in sorted(
                self._raw_stats.values(),
                key=lambda item: item["total_posts"],
                reverse=True,
            )
            if x["author"] != "[deleted]"
        ]

    def add_post(self, post: dict[str, Any], rank: int):
        if post["author"] not in self._raw_stats:
            self._raw_stats[post["author"]] = {
                "author": post["author"],
                "total_score": 0,
                "total_posts": 0,
                "post_ranks": [],
                "verified": False,
                "has_assigned_flair": False,
            }
        stats = self._raw_stats[post["author"]]
        stats["total_score"] += post["score"]
        stats["total_posts"] += 1
        stats["post_ranks"].append(rank)
        user_flair = post.get("author_flair_text")
        if user_flair is not None:
            stats["has_assigned_flair"] = True
            self._users_with_flair_count += 1
            if _is_likely_verification_flair(user_flair):
                self._users_with_verified_count += 1
                stats["verified"] = True


def _is_likely_verification_flair(flair_text: str):
    flair_text = flair_text.lower()
    if "verified" in flair_text or "approved" in flair_text:
        return True
    if flair_text == "ver" or flair_text == "vreq" or flair_text == ".":
        return True
    return False
