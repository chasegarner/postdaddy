import logging
from typing import Any

import requests

from shared.reddit import (
    INDEXER_APP_USER_AGENT,
    SUBREDDIT_NAME_REGEX,
    error,
    reddit_request,
)
from shared.reddit.validator_model import AboutSubreddit

logger = logging.getLogger(__name__)


@reddit_request("/r/<subreddit>/about")
def get_info_for_subreddit(
    subreddit: str,
    session: requests.Session | None = None,
    user_agent: str = INDEXER_APP_USER_AGENT,
) -> AboutSubreddit:
    if not SUBREDDIT_NAME_REGEX.match(subreddit):
        raise error.SubredditNoExist

    try:
        request = _get_request(subreddit, session, user_agent)
    except requests.RequestException:
        raise

    if request is None or request.status_code >= 500:
        raise error.RedditError

    try:
        data = request.json()
    except requests.JSONDecodeError:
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


def _get_request(subreddit: str, session: requests.Session | None, user_agent: str):
    # TODO: Remove non-OAuth version
    if not session:
        the_session = requests
        url = f"https://www.reddit.com/r/{subreddit}/about/.json?"
    else:
        the_session = session
        url = f"https://oauth.reddit.com/r/{subreddit}/about"
    try:
        with the_session.get(
            url, headers={"User-Agent": user_agent}, allow_redirects=False, timeout=5
        ) as page:
            return page
    except requests.Timeout:
        logging.error("Timed out getting the about info for r/{%s}", subreddit)
        return None


def _does_subreddit_not_exist(data: dict[str, Any]):
    try:
        return data["error"] == 404 and data["reason"] == "Not Found"
    except:
        return False
