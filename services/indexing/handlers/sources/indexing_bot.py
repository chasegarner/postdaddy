import logging
from time import time
from typing import Iterator, Optional, TypedDict

import requests

from shared.reddit import MAIN_APP_USER_AGENT, make_reddit_api_url
from shared.reddit.authorization import (
    ScriptAppRedditSecret,
    get_new_access_token_with_password,
)


class _TempToken(TypedDict):
    token: Optional[str]
    expiry: Optional[int]


logger = logging.getLogger(__name__)

_last_access_token: _TempToken = {"token": None, "expiry": None}


class _AllowedPostTypes(TypedDict):
    images: bool
    text: bool
    videos: bool
    links: bool
    spoilers: bool


class SubredditAutocompleteV1Entry(TypedDict):
    numSubscribers: int
    name: str
    allowedPostTypes: _AllowedPostTypes
    id: str
    primaryColor: str
    communityIcon: str
    icon: str


class RedditAutocompleteV1Response(TypedDict):
    subreddits: list[SubredditAutocompleteV1Entry]


def get_subreddit_autocomplete_data(
    query: str, nsfw: bool, secret: ScriptAppRedditSecret
) -> Iterator[SubredditAutocompleteV1Entry]:
    access_token = _get_token(secret)
    entries = _get_autocomplete_subreddit_v1(query, nsfw, access_token)
    return iter(entries["subreddits"])


def _get_token(secret: ScriptAppRedditSecret):
    global _last_access_token
    token_valid = (
        _last_access_token["expiry"] is not None
        and int(time()) < _last_access_token["expiry"]
    )
    if _last_access_token["token"] is None or not token_valid:
        token_payload = get_new_access_token_with_password(secret)
        _last_access_token["token"] = token_payload["access_token"]
        _last_access_token["expiry"] = int(time()) + token_payload["expires_in"] - 60
    return _last_access_token["token"]


def _get_autocomplete_subreddit_v1(
    query: str, nsfw: bool, access_token: str
) -> RedditAutocompleteV1Response:
    headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    logger.warn("Request %s; nsfw: %s", query, nsfw)
    params = {
        "include_over_18": nsfw,
        "include_profiles": False,
        "query": query[:24] if len(query) > 25 else query,
    }
    with requests.get(
        make_reddit_api_url("api/subreddit_autocomplete"),
        params=params,
        headers=headers,
    ) as response:
        return response.json()
