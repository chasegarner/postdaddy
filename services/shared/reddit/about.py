from http import HTTPStatus
import json
import logging
from typing import Any, Final

from shared.reddit import SUBREDDIT_NAME_REGEX, error
from shared.reddit.client import RedditClient
from shared.reddit.validator_model import AboutSubreddit

logger: Final = logging.getLogger(__name__)


def get_info_for_subreddit(
    reddit_client: RedditClient,
    subreddit: str,
    access_token: str,
) -> AboutSubreddit:
    if not SUBREDDIT_NAME_REGEX.match(subreddit):
        raise error.SubredditNoExist

    request = reddit_client.get_subreddit_info(access_token, subreddit)

    if request is None or request.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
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
            raise RuntimeError

    return data["data"]


def _does_subreddit_not_exist(data: dict[str, Any]):
    try:
        return data["error"] == HTTPStatus.NOT_FOUND and data["reason"] == "Not Found"
    except Exception:
        return False
