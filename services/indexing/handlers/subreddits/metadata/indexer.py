from dataclasses import dataclass
import logging
from typing import (
    cast,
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
from shared.reddit.validator import ContentValidator
from shared.reddit.validator_model import (
    SubredditAccessError,
    SubredditErrorCode,
    SubredditSpecificRules,
)
from shared.util import get_iso_time_string


logger = logging.getLogger(__name__)


@dataclass
class _SubredditMetadata:
    rules: Optional[SubredditSpecificRules]
    code: Optional[SubredditErrorCode]
    flair: Optional[list[UserVisibleLinkFlair]]
    attributes: model.SubredditAttributes


class _SubredditMetadataBuilderTask(
    IndexingTask[DynamoAdapter, _SubredditMetadata, model.SubredditRulesInfo]
):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._data: Optional[_SubredditMetadata] = None
        self._flair: Optional[UserVisibleLinkFlair] = None

    @property
    def _partition_key(self):
        return model.make_subreddit_rules_partition_key(self._subreddit_name)

    @property
    def name(self):
        return f'Subreddit Rules Task for "{self._subreddit_name}"'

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
                "rules": None,
                "index_version": 1,
                "code": None,
                "flair": [],
                "attributes": {
                    "nsfw": False,
                    "title": "",
                    "description": "",
                    "icon_url": "",
                },
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": model.SUBREDDIT_METADATA_SORT_KEY},
                values_to_update={"loading": True},
            )

    def index(self, item: Optional[_SubredditMetadata], position: int):
        self._data = item

    def write_index(self, adapter: DynamoAdapter, run_info: model.SubredditRulesInfo):
        if self._data is None:
            return

        if self._data.code is None:
            metadata_row: model.SubredditMetadataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
                "loading": False,
                "last_updated": get_iso_time_string(),
                "rules": self._data.rules,
                "code": None,
                "index_version": 1,
                "flair": self._data.flair if self._data.flair is not None else [],
                "attributes": self._data.attributes,
            }
        else:
            metadata_row: model.SubredditMetadataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_METADATA_SORT_KEY,
                "loading": False,
                "last_updated": get_iso_time_string(),
                "rules": None,
                "code": self._data.code,
                "index_version": 1,
                "flair": [],
                "attributes": self._data.attributes,
            }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditMetadataIndexer(
    IndexRunner[DynamoAdapter, _SubredditMetadata, model.SubredditRulesInfo]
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
        return model.SubredditRulesInfo()

    def get_data_source(
        self, run_info: model.SubredditRulesInfo
    ) -> Optional[Iterator[_SubredditMetadata]]:
        validator = ContentValidator()
        reddit: Reddit = get_praw_via_password(self._secret)
        subreddit: praw_models.Subreddit = reddit.subreddit(self._subreddit_name)
        result = validator.provide_rules_using_subreddit(subreddit)
        flair = get_subreddit_flair(self._subreddit_name, self._secret)
        if "reason" in result:
            result = cast(SubredditAccessError, result)
            return iter(
                [
                    _SubredditMetadata(
                        None,
                        result["reason"],
                        None,
                        {
                            "nsfw": False,
                            "title": "",
                            "description": "",
                            "icon_url": "",
                        },
                    )
                ]
            )
        return iter(
            [
                _SubredditMetadata(
                    result["subreddit"],
                    None,
                    flair,
                    {
                        "nsfw": subreddit.over18,
                        "title": subreddit.title,
                        "description": subreddit.public_description,
                        "icon_url": subreddit.community_icon,
                    },
                )
            ]
        )
