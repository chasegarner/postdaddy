from typing import Any

import requests

from shared.reddit import INDEXER_APP_USER_AGENT, error
from shared.reddit.validator_model import AboutSubreddit


def get_info_for_subreddit(subreddit: str) -> AboutSubreddit:
    data = _get_request(subreddit).json()

    if "error" in data:
        if error.is_private_subreddit(data):
            raise error.SubredditPrivate
        elif error.is_banned_subreddit(data):
            raise error.SubredditBanned
        elif error.is_quarantined_subreddit(data):
            raise error.SubredditQuarantined
        elif _does_subreddit_not_exist(data):
            raise error.SubredditNoExist
        elif error.is_other_subreddit_error(data):
            raise error.SubredditError
        else:
            raise

    return data["data"]


def _get_request(subreddit: str):
    with requests.get(
        f"https://www.reddit.com/r/{subreddit}/about/.json?",
        headers={"User-Agent": INDEXER_APP_USER_AGENT},
        allow_redirects=False,
    ) as page:
        return page


def _does_subreddit_not_exist(data: dict[str, Any]):
    try:
        return data["error"] == 404 and data["reason"] == "Not Found"
    except:
        return False
