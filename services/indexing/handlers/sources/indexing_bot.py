from collections.abc import Iterator
import logging
from time import time
from typing import TypedDict

import requests

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import (
    MAIN_APP_USER_AGENT,
    flair as flair_lib,
    make_reddit_api_url,
    reddit_request,
)
from shared.reddit.authorization import (
    RedditPermissionsError,
    RedditServiceUnavaliableError,
    ScriptAppRedditSecret,
    get_new_access_token_with_password,
)
from shared.reddit.rules import SubredditErrorCode, provide_rules_using_subreddit


class _TempToken(TypedDict):
    token: str | None
    expiry: int | None


logger = logging.getLogger(__name__)

_stored_tokens: dict[str, _TempToken] = {}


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


@reddit_request("/api/subreddit_autocomplete")
def get_subreddit_autocomplete_data(
    query: str, nsfw: bool, secret: ScriptAppRedditSecret
) -> Iterator[SubredditAutocompleteV1Entry]:
    access_token = _get_token(secret)
    entries = _get_autocomplete_subreddit_v1(query, nsfw, access_token)
    return iter(entries["subreddits"])


def get_subreddit_about(subreddit: str, secret: ScriptAppRedditSecret):
    access_token = _get_token(secret)
    session = requests.Session()
    session.headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    about = provide_rules_using_subreddit(session, subreddit)
    if about["code"] == SubredditErrorCode.REDDIT_ERROR:
        raise StopIndexing
    return about


def get_subreddit_flair(subreddit: str, secret: ScriptAppRedditSecret):
    access_token = _get_token(secret)
    session = requests.Session()
    session.headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    try:
        flair = flair_lib.get_flair_for_subreddit(session, subreddit)
    except flair_lib.FlairRetrievalError:
        raise StopIndexing
    return flair


def _get_token(secret: ScriptAppRedditSecret):
    global _stored_tokens

    try:
        last_access_token = _stored_tokens[secret["username"]]
    except KeyError:
        last_access_token: _TempToken = {"token": None, "expiry": None}

    token_valid = (
        last_access_token["expiry"] is not None
        and int(time()) < last_access_token["expiry"]
    )
    if last_access_token["token"] is None or not token_valid:
        try:
            token_payload = get_new_access_token_with_password(secret)
        except (RedditPermissionsError, RedditServiceUnavaliableError):
            raise StopIndexing
        last_access_token["token"] = token_payload["access_token"]
        last_access_token["expiry"] = int(time()) + token_payload["expires_in"] - 60

    _stored_tokens[secret["username"]] = last_access_token

    return last_access_token["token"]


def _get_autocomplete_subreddit_v1(
    query: str, nsfw: bool, access_token: str
) -> RedditAutocompleteV1Response:
    headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    params = {
        "include_over_18": nsfw,
        "include_profiles": False,
        "query": query[:24] if len(query) > 25 else query,
    }
    try:
        with requests.get(
            make_reddit_api_url("api/subreddit_autocomplete"),
            params=params,
            headers=headers,
            timeout=5,
        ) as response:
            if response.status_code >= 500:
                raise StopIndexing
            return response.json()
    except requests.Timeout:
        logger.error("Request timed out while retrieving autocomplete data")
        raise StopIndexing
