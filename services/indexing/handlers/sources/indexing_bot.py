import logging

from indexing.handlers.sources.error import StopIndexing
from shared.reddit import MAIN_APP_USER_AGENT, flair as flair_lib
from shared.reddit.rules import SubredditErrorCode, provide_rules_using_subreddit

logger = logging.getLogger(__name__)


def get_subreddit_about(subreddit: str, access_token: str):
    headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    about = provide_rules_using_subreddit(headers, subreddit)
    if about["code"] == SubredditErrorCode.REDDIT_ERROR:
        raise StopIndexing
    return about


def get_subreddit_flair(subreddit: str, access_token: str):
    headers = {
        "Authorization": f"bearer {access_token}",
        "User-Agent": MAIN_APP_USER_AGENT,
    }
    try:
        flair = flair_lib.get_flair_for_subreddit(headers, subreddit)
    except flair_lib.FlairRetrievalError:
        raise StopIndexing
    return flair
