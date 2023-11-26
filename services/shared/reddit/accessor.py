import contextlib

import asyncpraw

from shared.error import ResourceNotFoundError
from shared.reddit import MAIN_APP_USER_AGENT
from shared.reddit.authorization import RedditConnectionsAccessor
from shared.reddit.client import RedditSecret


@contextlib.contextmanager
def _get_async_praw(secret: RedditSecret, refresh_token: str):
    with asyncpraw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=MAIN_APP_USER_AGENT,
        refresh_token=refresh_token,
    ) as apraw:
        yield apraw


@contextlib.contextmanager
def get_async_praw_with_accessor(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    entity_id: str,
    account_name: str,
):
    with _get_async_praw(
        reddit_secret,
        _get_entity_refresh_token(accessor, entity_id, account_name),
    ) as apraw:
        yield apraw


def _get_entity_refresh_token(
    accessor: RedditConnectionsAccessor,
    entity_id: str,
    account_name: str,
):
    token_data = accessor.get_refresh_token(entity_id, account_name)
    if not token_data:
        error_message = (
            f'Reddit account "{account_name}" is not linked to entity_id "{entity_id}"'
        )
        raise ResourceNotFoundError(error_message)
    return token_data.token
