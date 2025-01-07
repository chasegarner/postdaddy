import logging
from typing import Final

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import flair as flair_lib
from shared.reddit.client import RedditClient
from shared.reddit.rules import SubredditErrorCode, provide_rules_using_subreddit

logger: Final = logging.getLogger(__name__)


def get_subreddit_about(reddit_client: RedditClient, subreddit: str, access_token: str):
    about = provide_rules_using_subreddit(reddit_client, access_token, subreddit)
    if about["code"] == SubredditErrorCode.REDDIT_ERROR:
        raise StopIndexing
    return about


def get_subreddit_flair(reddit_client: RedditClient, subreddit: str, access_token: str):
    try:
        flair = flair_lib.get_flair_for_subreddit(
            reddit_client, access_token, subreddit
        )
    except flair_lib.FlairRetrievalError:
        raise StopIndexing
    return flair
