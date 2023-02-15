from dataclasses import dataclass
import logging
from typing import (
    Iterator,
    Optional,
)

from praw import models as praw_models, Reddit

from indexing.handlers.sources.indexing_bot import get_subreddit_flair
from indexing.handlers.subreddits.metadata import model
from indexing.runner import IndexRunner
from indexing.task import IndexingTask
from shared.dynamo import DynamoAdapter
from shared.reddit.accessor import get_praw_via_password
from shared.reddit.authorization import ScriptAppRedditSecret
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.rules import provide_rules_using_subreddit
from shared.reddit.validator_model import (
    SubredditMetadata,
)
from shared.util import get_iso_time_string


logger = logging.getLogger(__name__)


@dataclass
class _SubredditMetadataContents:
    metadata: SubredditMetadata
    flair: list[UserVisibleLinkFlair]


class _SubredditMetadataBuilderTask(
    IndexingTask[DynamoAdapter, _SubredditMetadataContents, model.SubredditMetadataInfo]
):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._data: Optional[_SubredditMetadataContents] = None

    @property
    def _partition_key(self):
        return model.make_subreddit_metadata_partition_key(self._subreddit_name)

    @property
    def name(self):
        return f'Subreddit metadata Task for "{self._subreddit_name}"'

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        if is_first_index:
            metadata_row: model.SubredditMetadataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
                "loading": True,
                "last_updated": None,
                "index_version": 1,
                "metadata": None,
                "flair": None,
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": model.SUBREDDIT_METADATA_SORT_KEY},
                values_to_update={"loading": True},
            )

    def index(self, item: Optional[_SubredditMetadataContents], position: int):
        self._data = item

    def write_index(
        self, adapter: DynamoAdapter, run_info: model.SubredditMetadataInfo
    ):
        if self._data is None:
            return

        metadata_row: model.IndexedSubredditMetadataRow = {
            "id": self._partition_key,
            "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
            "loading": False,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "metadata": self._data.metadata,
            "flair": self._data.flair,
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
        secret: ScriptAppRedditSecret,
    ):
        self._subreddit_name = subreddit_name.lower()
        self._writer = table_adapter
        self._steps = [
            _SubredditMetadataBuilderTask(self._subreddit_name),
        ]
        self._secret = secret

    def get_initial_run_info(self):
        return model.SubredditMetadataInfo()

    def get_data_source(
        self, run_info: model.SubredditMetadataInfo
    ) -> Optional[Iterator[_SubredditMetadataContents]]:
        reddit: Reddit = get_praw_via_password(self._secret)
        subreddit: praw_models.Subreddit = reddit.subreddit(self._subreddit_name)
        result = provide_rules_using_subreddit(subreddit)
        flair = get_subreddit_flair(self._subreddit_name, self._secret)
        contents = _SubredditMetadataContents(result, flair)
        return iter([contents])
