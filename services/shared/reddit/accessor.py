import praw  # type: ignore

from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret


def get_praw(secret: RedditSecret, refresh_token: str):
    return praw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent="web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
        refresh_token=refresh_token,
    )


def get_praw_via_accessor(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    principal_id: str,
    account_name: str,
):
    refresh_token = accessor.get_refresh_token(principal_id, account_name)
    return get_praw(reddit_secret, refresh_token)
