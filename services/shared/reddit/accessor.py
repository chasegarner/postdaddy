import praw

from shared.error import ResourceNotFoundError
from shared.reddit import MAIN_APP_USER_AGENT
from shared.reddit.authorization import RedditConnectionsAccessor, RedditSecret


def get_praw(secret: RedditSecret, refresh_token: str):
    return praw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=MAIN_APP_USER_AGENT,
        refresh_token=refresh_token,
    )


def get_praw_via_accessor(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    principal_id: str,
    account_name: str,
):
    token_data = accessor.get_refresh_token(principal_id, account_name)
    if not token_data:
        raise ResourceNotFoundError(
            f'Reddit account "{account_name}" is not linked to principal_id "{principal_id}"'
        )
    return get_praw(reddit_secret, token_data.token)
