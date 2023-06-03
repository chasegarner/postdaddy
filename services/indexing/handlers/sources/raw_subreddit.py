import logging

import requests

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import INDEXER_APP_USER_AGENT, error, reddit_request

logger = logging.getLogger(__name__)


@reddit_request("/r/<subreddit>/<category>")
def get_listings(subreddit: str, category: str, timeframe: str):
    after: str | None = None
    current_id: str | None = None
    for _ in range(10):
        part = _get_request_part(subreddit, category, timeframe, 100, after)
        try:
            for item in part["data"]["children"]:
                yield item["data"]
                current_id = item["data"]["id"]
        except KeyError:
            if error.is_private_subreddit(part):
                raise error.SubredditPrivate
            elif error.is_banned_subreddit(part):
                raise error.SubredditBanned
            elif error.is_quarantined_subreddit(part):
                raise error.SubredditQuarantined
            elif error.is_other_subreddit_error(part):
                raise error.SubredditError
            else:
                raise
        after = current_id


def _get_request_part(
    subreddit: str, category: str, timeframe: str, limit: int, after: str | None
):
    return _get_request(subreddit, category, timeframe, limit, after).json()


def _get_request(
    subreddit: str, category: str, timeframe: str, limit: int, after: str | None
):
    if after:
        after_param = f"&after=t3_{after}"
    else:
        after_param = ""

    try:
        with requests.get(
            f"https://www.reddit.com/r/{subreddit}/{category}/.json?t={timeframe}&limit={limit}{after_param}",
            headers={"User-Agent": INDEXER_APP_USER_AGENT},
            allow_redirects=False,
            timeout=20,
        ) as response:
            if response.status_code >= 500:
                raise StopIndexing
            return response
    except requests.Timeout:
        logger.error(
            "Request timed out while retrieving subreddit data for r/%s (%s, %s)",
            subreddit,
            category,
            timeframe,
        )
        raise StopIndexing


@reddit_request("/r/<subreddit>/<category>")
def does_subreddit_exist(subreddit_name: str):
    response = _get_request(subreddit_name, "top", "year", limit=1, after=None)

    if response.status_code >= 500:
        raise StopIndexing

    try:
        data = response.json()
    except requests.exceptions.JSONDecodeError:
        return False
    does_not_exist = (
        response.status_code == 404
        and data["message"] == "Not Found"
        and data.get("reason", None) is None
    )
    return not does_not_exist
