from typing import Optional

import requests


def get_posts(username: str, category: str, timeframe: str):
    return _get(username, "submitted", category, timeframe)


def get_comments(username: str, category: str, timeframe: str):
    return _get(username, "comments", category, timeframe)


def _get(username: str, type: str, category: str, timeframe: str):
    after: Optional[str] = None
    current_id: Optional[str] = None
    for _ in range(10):
        part = _get_request_part(username, type, category, timeframe, 100, after)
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
            raise
        after = current_id


def _get_request_part(
    username: str,
    type: str,
    category: str,
    timeframe: str,
    limit: int,
    after: Optional[str],
):
    return _get_request(username, type, category, timeframe, limit, after).json()


def _get_request(
    username: str,
    type: str,
    category: str,
    timeframe: str,
    limit: int,
    after: Optional[str],
):
    if after:
        after_param = f"&after=t3_{after}"
    else:
        after_param = ""

    with requests.get(
        f"https://www.reddit.com/user/{username}/{type}/.json?t={timeframe}&limit={limit}&sort={category}{after_param}",
        headers={"User-Agent": "web:agent-for-reddit-stats:v0.1.0 (by /u/chasegarner)"},
        allow_redirects=False,
    ) as page:
        return page


def does_redditor_exist(username: str):
    response = _get_request(username, "submitted", "top", "year", limit=1, after=None)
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


if __name__ == "__main__":
    from pprint import pprint

    pprint(does_redditor_exist("fredrickbear"))
