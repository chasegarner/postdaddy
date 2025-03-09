from collections.abc import Iterator
from dataclasses import dataclass
import logging
from typing import Final

from indexing.handlers.sources.indexing_bot import (
    get_subreddit_about,
    get_subreddit_flair,
)
from indexing.handlers.subreddits.metadata import model
from indexing.runner import IndexRunner
from indexing.task import IndexingTask
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string
from shared.reddit.client import RedditClient
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator_model import SubredditMetadata

logger: Final = logging.getLogger(__name__)


@dataclass(frozen=True)
class _SubredditMetadataContents:
    metadata: SubredditMetadata
    flair: list[UserVisibleLinkFlair]


class _SubredditMetadataBuilderTask(
    IndexingTask[DynamoAdapter, _SubredditMetadataContents, model.SubredditMetadataInfo]
):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._data: _SubredditMetadataContents | None = None

    @property
    def _partition_key(self):
        return model.make_subreddit_metadata_partition_key(self._subreddit_name)

    @property
    def name(self):
        return f'Subreddit metadata Task for "{self._subreddit_name}"'

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        if is_first_index:
            metadata_row: model.SubredditMetadataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
                "last_updated": None,
                "index_version": 3,
                "metadata": None,
                "flair": None,
                "last_attempt": get_iso_time_string(),
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": model.SUBREDDIT_METADATA_SORT_KEY},
                values_to_update={"last_attempt": get_iso_time_string()},
            )

    def index(self, item: _SubredditMetadataContents | None, position: int):
        self._data = item

    def write_index(
        self, adapter: DynamoAdapter, run_info: model.SubredditMetadataInfo
    ):
        if self._data is None:
            return

        metadata_row: model.IndexedSubredditMetadataRow = {
            "id": self._partition_key,
            "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
            "last_updated": get_iso_time_string(),
            "index_version": 3,
            "metadata": self._data.metadata,
            "flair": self._data.flair,
            "last_attempt": None,
        }

        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditMetadataIndexer(
    IndexRunner[DynamoAdapter, _SubredditMetadataContents, model.SubredditMetadataInfo]
):
    def __init__(
        self,
        subreddit_name: str,
        table_adapter: DynamoAdapter,
        reddit_client: RedditClient,
        access_token: str,
    ):
        self._subreddit_name = subreddit_name.lower()
        self._writer = table_adapter
        self._steps = [
            _SubredditMetadataBuilderTask(self._subreddit_name),
        ]
        self._reddit_client = reddit_client
        self._access_token = access_token

    def get_initial_run_info(self):
        return model.SubredditMetadataInfo()

    def get_data_source(
        self, run_info: model.SubredditMetadataInfo
    ) -> Iterator[_SubredditMetadataContents] | None:
        result = get_subreddit_about(
            self._reddit_client, self._subreddit_name, self._access_token
        )
        flair = get_subreddit_flair(
            self._reddit_client, self._subreddit_name, self._access_token
        )
        contents = _SubredditMetadataContents(result, flair)
        return iter([contents])
