from typing import Any

import requests

from indexing.handlers import error
from shared.reddit import INDEXER_APP_USER_AGENT


def get_info_for_subreddit(subreddit: str) -> dict[str, Any]:
    data = _get_request(subreddit).json()

    if "error" in data:
        if _is_private_subreddit(data):
            raise error.SubredditPrivate
        elif _is_banned_subreddit(data):
            raise error.SubredditBanned
        elif _is_quarantined_subreddit(data):
            raise error.SubredditQuarantined
        elif _does_subreddit_not_exist(data):
            raise error.SubredditNoExist
        elif _is_other_error(data):
            raise error.SubredditError
        else:
            raise

    return data


def _get_request(subreddit: str):
    with requests.get(
        f"https://www.reddit.com/r/{subreddit}/about/.json?",
        headers={"User-Agent": INDEXER_APP_USER_AGENT},
        allow_redirects=False,
    ) as page:
        return page


def _is_banned_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "banned" and data["error"] == 404
    except:
        return False


def _is_private_subreddit(data: dict[str, Any]):
    try:
        return (data["reason"] == "private" or data["reason"] == "gold_only") and data[
            "error"
        ] == 403
    except:
        return False


def _is_quarantined_subreddit(data: dict[str, Any]):
    try:
        return data["reason"] == "quarantined" and data["error"] == 403
    except:
        return False


def _is_other_error(data: dict[str, Any]):
    try:
        return data["error"] is not None
    except:
        return False


def _does_subreddit_not_exist(data: dict[str, Any]):
    try:
        return data["error"] == 404 and data["reason"] == "Not Found"
    except:
        return False
