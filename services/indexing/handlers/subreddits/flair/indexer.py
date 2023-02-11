from dataclasses import dataclass
import logging
from typing import (
    Iterator,
    Optional,
)

from indexing.handlers.sources.indexing_bot import get_subreddit_flair
from indexing.handlers.subreddits.flair import model
from indexing.runner import IndexRunner
from indexing.task import IndexingTask
from shared.dynamo import DynamoAdapter
from shared.reddit.authorization import ScriptAppRedditSecret
from shared.reddit.flair import UserVisibleLinkFlair
from shared.util import get_iso_time_string


logger = logging.getLogger(__name__)


@dataclass
class _SubredditFlairData:
    flair: list[UserVisibleLinkFlair]


class _SubredditFlairBuilderTask(
    IndexingTask[DynamoAdapter, _SubredditFlairData, model.SubredditFlairInfo]
):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._data: Optional[_SubredditFlairData] = None

    @property
    def _partition_key(self):
        return model.make_subreddit_rules_partition_key(self._subreddit_name)

    @property
    def name(self):
        return f'Subreddit Flair Task for "{self._subreddit_name}"'

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        if is_first_index:
            metadata_row: model.SubredditFlairRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_FLAIR_SORT_KEY,
                "loading": True,
                "last_updated": None,
                "index_version": 1,
                "flair": [],
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": model.SUBREDDIT_FLAIR_SORT_KEY},
                values_to_update={"loading": True},
            )

    def index(self, item: _SubredditFlairData, position: int):
        self._data = item

    def write_index(self, adapter: DynamoAdapter, run_info: model.SubredditFlairInfo):
        if self._data is None:
            return

        metadata_row: model.SubredditFlairRow = {
            "id": self._partition_key,
            "sort_key": model.SUBREDDIT_FLAIR_SORT_KEY,
            "loading": False,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "flair": self._data.flair,
        }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditFlairIndexer(
    IndexRunner[DynamoAdapter, _SubredditFlairData, model.SubredditFlairInfo]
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
            _SubredditFlairBuilderTask(self._subreddit_name),
        ]
        self._secret = secret

    def get_initial_run_info(self):
        return model.SubredditFlairInfo()

    def get_data_source(
        self, run_info: model.SubredditFlairInfo
    ) -> Iterator[_SubredditFlairData]:
        flair = get_subreddit_flair(self._subreddit_name, self._secret)
        return iter([_SubredditFlairData(flair)])
