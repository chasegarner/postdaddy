import asyncpraw
import praw

from shared.error import ResourceNotFoundError
from shared.reddit import INDEXER_APP_USER_AGENT, MAIN_APP_USER_AGENT
from shared.reddit.authorization import (
    RedditConnectionsAccessor,
    RedditSecret,
    ScriptAppRedditSecret,
)


def get_praw(secret: RedditSecret, refresh_token: str):
    return praw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=MAIN_APP_USER_AGENT,
        refresh_token=refresh_token,
    )


def get_async_praw(secret: RedditSecret, refresh_token: str):
    return asyncpraw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=MAIN_APP_USER_AGENT,
        refresh_token=refresh_token,
    )


def get_praw_with_password(secret: ScriptAppRedditSecret):
    return praw.Reddit(
        client_id=secret["client_id"],
        client_secret=secret["client_secret"],
        user_agent=INDEXER_APP_USER_AGENT,
        username=secret["username"],
        password=secret["password"],
    )


def get_praw_with_accessor(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    entity_id: str,
    account_name: str,
):
    return get_praw(
        reddit_secret,
        _get_entity_refresh_token(accessor, entity_id, account_name),
    )


def get_async_praw_with_accessor(
    *,
    reddit_secret: RedditSecret,
    accessor: RedditConnectionsAccessor,
    entity_id: str,
    account_name: str,
):
    return get_async_praw(
        reddit_secret,
        _get_entity_refresh_token(accessor, entity_id, account_name),
    )


def _get_entity_refresh_token(
    accessor: RedditConnectionsAccessor,
    entity_id: str,
    account_name: str,
):
    token_data = accessor.get_refresh_token(entity_id, account_name)
    if not token_data:
        raise ResourceNotFoundError(
            f'Reddit account "{account_name}" is not linked to entity_id "{entity_id}"'
        )
    return token_data.token
