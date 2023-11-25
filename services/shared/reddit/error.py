from http import HTTPStatus
from typing import Any


class SubredditException(Exception):
    pass


class SubredditBanned(SubredditException):
    pass


class SubredditQuarantined(SubredditException):
    pass


class SubredditPrivate(SubredditException):
    pass


class SubredditError(SubredditException):
    pass


class SubredditNoExist(SubredditException):
    pass


class RedditError(SubredditException):
    pass


def is_banned_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "banned" and data["error"] == HTTPStatus.NOT_FOUND
    except Exception:
        return False


def is_quarantined_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "quarantined" and data["error"] == HTTPStatus.FORBIDDEN
    except Exception:
        return False


def is_private_subreddit(data: dict[str, Any]):
    try:
        return (data["reason"] in {"private", "gold_only"}) and data[
            "error"
        ] == HTTPStatus.FORBIDDEN
    except Exception:
        return False


def is_other_subreddit_error(data: dict[str, Any]):
    try:
        return data["error"] is not None
    except Exception:
        return False
