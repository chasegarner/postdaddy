from indexing.handlers.autocomplete import SubredditAutocompleteHandler
from indexing.handlers.redditor import RedditorHandler
from indexing.handlers.subreddits.handler import (
    SubredditMetadataHandler,
    SubredditPostsHandler,
)
from shared.reddit import ContentPeriod
from shared.settings import SettingsAccessor


class RedditIndexingController:
    def __init__(
        self,
        *,
        subreddit_metadata_handler: SubredditMetadataHandler,
        subreddit_posts_handler: SubredditPostsHandler,
        subreddit_autocomplete_handler: SubredditAutocompleteHandler,
        redditor_handler: RedditorHandler,
        settings_accessor: SettingsAccessor,
    ):
        self._subreddit_metadata_handler = subreddit_metadata_handler
        self._subreddit_posts_handler = subreddit_posts_handler
        self._subreddit_autocomplete_handler = subreddit_autocomplete_handler
        self._redditor_handler = redditor_handler
        self._settings_accessor = settings_accessor

    def get_subreddit_data(self, subreddit_name: str, period: ContentPeriod):
        return self._subreddit_posts_handler.get_all_data(
            subreddit_name.lower(), period
        )

    def get_subreddit_attributes(self, subreddit_name: str):
        return self._subreddit_metadata_handler.get_attributes_with_status(
            subreddit_name
        )

    def get_paginated_post_data(
        self,
        *,
        subreddit_name: str,
        period: ContentPeriod,
        page_size: int,
        page_number: int,
        media_only: bool,
    ):
        return self._subreddit_posts_handler.get_paginated_posts(
            subreddit_name=subreddit_name.lower(),
            period=period,
            page_size=page_size,
            page_number=page_number,
            media_only=media_only,
        )

    def get_redditor_data(self, redditor_name: str):
        return self._redditor_handler.get_all_data(redditor_name.lower())

    def get_best_times_for_subreddit(
        self, subreddit_name: str, period: ContentPeriod, timezone: str
    ):
        return self._subreddit_posts_handler.get_all_best_time_data(
            subreddit_name.lower(), ContentPeriod("year"), timezone
        )

    def get_subreddit_name_autocompletions(self, subreddit_prefix: str, *, nsfw: bool):
        return self._subreddit_autocomplete_handler.get_all_data(
            subreddit_prefix.lower(), nsfw=nsfw
        )

    def force_request_index_subreddit_posts(
        self, subreddit_name: str, period: ContentPeriod
    ):
        return self._subreddit_posts_handler.force_request_indexing(
            subreddit_name.lower(), period
        )

    def force_request_subreddit_metadata(self, subreddit_name: str):
        return self._subreddit_metadata_handler.get_raw_metadata(subreddit_name.lower())

    def force_request_subreddit_autocomplete(self, subreddit_prefix: str):
        nsfw_data = self._subreddit_autocomplete_handler.get_all_data(
            subreddit_prefix.lower(), nsfw=True
        )
        sfw_data = self._subreddit_autocomplete_handler.get_all_data(
            subreddit_prefix.lower(), nsfw=False
        )
        return nsfw_data, sfw_data
