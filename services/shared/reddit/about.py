import json
import logging
from typing import Any

import httpx

from shared.reddit import (
    MAIN_APP_USER_AGENT,
    SUBREDDIT_NAME_REGEX,
    error,
    reddit_request,
)
from shared.reddit.validator_model import AboutSubreddit

logger = logging.getLogger(__name__)


@reddit_request("/r/<subreddit>/about")
def get_info_for_subreddit(
    subreddit: str,
    access_token: str,
) -> AboutSubreddit:
    if not SUBREDDIT_NAME_REGEX.match(subreddit):
        raise error.SubredditNoExist

    request = _get_request(subreddit, access_token)

    if request is None or request.status_code >= 500:
        raise error.RedditError

    try:
        data = request.json()
    except json.JSONDecodeError:
        raise error.SubredditNoExist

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
            logger.error("Failed to load subreddit data: %s", data)
            raise error.SubredditError
        else:
            raise

    return data["data"]


def _get_request(subreddit: str, access_token: str):
    # TODO: Remove non-OAuth version
    if not access_token:
        url = f"https://www.reddit.com/r/{subreddit}/about/.json?"
    else:
        url = f"https://oauth.reddit.com/r/{subreddit}/about"
    try:
        return httpx.get(
            url,
            headers={
                "User-Agent": MAIN_APP_USER_AGENT,
                "Authorization": f"bearer {access_token}",
            },
            timeout=5,
        )
    except httpx.TimeoutException:
        logging.error("Timed out getting the about info for r/{%s}", subreddit)
        return None


def _does_subreddit_not_exist(data: dict[str, Any]):
    try:
        return data["error"] == 404 and data["reason"] == "Not Found"
    except:
        return False
