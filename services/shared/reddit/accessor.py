import contextlib

import asyncpraw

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


def _get_async_praw_flat(secret: RedditSecret, refresh_token: str):
    return asyncpraw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=MAIN_APP_USER_AGENT,
        refresh_token=refresh_token,
    )


def get_async_praw_for_service_account(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    service_account_identifier: str,
):
    service_account_name = accessor.get_service_account_name(service_account_identifier)
    if not service_account_name:
        raise NoServiceAccountError
    try:
        return _get_async_praw_flat(
            reddit_secret,
            _get_entity_refresh_token(accessor, "PostDaddy", service_account_name),
        )
    except Exception as e:
        raise NoServiceAccountError from e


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
        raise TokenDeauthorizedError
    return token_data.token


class TokenDeauthorizedError(Exception):
    pass


class NoServiceAccountError(Exception):
    pass
