from typing import Iterator, TypedDict

import requests

from shared.reddit.authorization import get_new_access_token, RedditSecret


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
    query: str,
) -> Iterator[SubredditAutocompleteV1Entry]:
    # TODO
    entries = _get_autocomplete_subreddit_v1(query, "")
    return iter(entries["subreddits"])


def _get_autocomplete_subreddit_v1(
    query: str, access_token: str
) -> RedditAutocompleteV1Response:
    headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": "web:agent-for-reddit:v0.1.0 (by /u/chasegarner)",
    }
    params = {
        "include_over_18": True,
        "include_profiles": False,
        "query": query[:24] if len(query) > 25 else query,
    }
    with requests.get(
        "https://oauth.reddit.com/api/subreddit_autocomplete",
        params=params,
        headers=headers,
    ) as response:
        return response.json()
