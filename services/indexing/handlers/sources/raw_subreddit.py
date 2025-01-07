from http import HTTPStatus
import json
import logging
from typing import Final

import httpx

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import error
from shared.reddit.client import RedditClient

logger: Final = logging.getLogger(__name__)


def get_listings(
    client: RedditClient,
    access_token: str,
    subreddit: str,
    category: str,
    timeframe: str,
):
    after: str | None = None
    current_id: str | None = None
    for _ in range(10):
        part = _get_request_part(
            client, access_token, subreddit, category, timeframe, 100, after
        ).json()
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
    client: RedditClient,
    access_token: str,
    subreddit: str,
    category: str,
    timeframe: str,
    limit: int,
    after: str | None,
):
    try:
        response = client.get_subreddit_listings(
            access_token, subreddit, category, timeframe, limit, after
        )
    except httpx.TimeoutException:
        logger.error(
            "Request timed out while retrieving subreddit data for r/%s (%s, %s)",
            subreddit,
            category,
            timeframe,
        )
        raise StopIndexing
    if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
        raise StopIndexing
    return response


def does_subreddit_exist(client: RedditClient, access_token: str, subreddit_name: str):
    response = _get_request_part(
        client, access_token, subreddit_name, "top", "year", limit=1, after=None
    )

    if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
        raise StopIndexing

    try:
        data = response.json()
    except json.JSONDecodeError:
        return False
    does_not_exist = (
        response.status_code == HTTPStatus.NOT_FOUND
        and data["message"] == "Not Found"
        and data.get("reason", None) is None
    )
    return not does_not_exist
