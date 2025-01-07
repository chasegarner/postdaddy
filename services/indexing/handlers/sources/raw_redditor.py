from enum import Enum, auto
from http import HTTPStatus
import json
import logging
from typing import Final

import httpx

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import MAIN_APP_USER_AGENT

logger: Final = logging.getLogger(__name__)


def get_posts(username: str, category: str, timeframe: str):
    return _get(username, "submitted", category, timeframe)


def get_comments(username: str, category: str, timeframe: str):
    return _get(username, "comments", category, timeframe)


def _get(username: str, content_type: str, category: str, timeframe: str):
    after: str | None = None
    current_id: str | None = None
    for _ in range(10):
        part = _get_request_part(
            username, content_type, category, timeframe, 100, after
        )
        try:
            for item in part["data"]["children"]:
                yield item["data"]
                current_id = item["data"]["id"]
        except KeyError:
            # if _is_private_subreddit(part):
            #     raise error.SubredditPrivate
            # elif _is_banned_subreddit(part):
            #     raise error.SubredditBanned
            # elif _is_quarantined_subreddit(part):
            #     raise error.SubredditQuarantined
            # elif _is_other_error(part):
            #     raise error.SubredditError
            # else:
            raise RuntimeError
        after = current_id


def _get_request_part(
    username: str,
    content_type: str,
    category: str,
    timeframe: str,
    limit: int,
    after: str | None,
):
    return _get_request(
        username, content_type, category, timeframe, limit, after
    ).json()


def _get_request(
    username: str,
    content_type: str,
    category: str,
    timeframe: str,
    limit: int,
    after: str | None,
):
    if after:
        after_param = f"&after=t3_{after}"
    else:
        after_param = ""

    try:
        response = httpx.get(
            f"https://www.reddit.com/user/{username}/{content_type}/.json?t={timeframe}&limit={limit}&sort={category}{after_param}",
            headers={"User-Agent": MAIN_APP_USER_AGENT},
            timeout=20,
        )
    except httpx.TimeoutException:
        logger.error("Request timed out while retrieving Redditor data")
        raise StopIndexing
    if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
        raise StopIndexing
    return response


class AccountStatus(Enum):
    NORMAL = auto()
    SUSPENDED = auto()
    NOEXIST_OR_SHADOWBANNED = auto()


# This can also mean banned or shadowbanned.
def get_redditor_status(username: str):
    response = _get_request(username, "submitted", "top", "year", limit=1, after=None)
    try:
        data = response.json()
    except json.JSONDecodeError:
        # TODO: Why is the return type False | AccountStatus?
        return False
    does_not_exist_or_shadowbanned = (
        response.status_code == HTTPStatus.NOT_FOUND
        and data["message"] == "Not Found"
        and data.get("reason", None) is None
    )
    if does_not_exist_or_shadowbanned:
        return AccountStatus.NOEXIST_OR_SHADOWBANNED
    is_suspended = (
        response.status_code == HTTPStatus.FORBIDDEN
        and data["message"] == "Forbidden"
        and data.get("reason", None) is None
    )
    if is_suspended:
        return AccountStatus.SUSPENDED
    return AccountStatus.NORMAL
