from dataclasses import dataclass
import logging
from typing import (
    cast,
    Iterator,
    Optional,
)

from indexing.handlers.sources.indexing_bot import get_subreddit_flair
from indexing.handlers.subreddits.metadata import model
from indexing.runner import IndexRunner
from indexing.task import IndexingTask
from shared.dynamo import DynamoAdapter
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
class SubredditRuleTypes:
    rules: Optional[SubredditSpecificRules]
    code: Optional[SubredditErrorCode]
    flair: Optional[list[UserVisibleLinkFlair]]


class SubredditRulesDataBuilderTask(
    IndexingTask[DynamoAdapter, SubredditRuleTypes, model.SubredditRulesInfo]
):
    def __init__(self, subreddit_name: str):
        self._subreddit_name = subreddit_name
        self._failed = False
        self._data: Optional[SubredditRuleTypes] = None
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
            metadata_row: model.SubredditRulesDataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_RULES_SORT_KEY,
                "loading": True,
                "last_updated": None,
                "rules": None,
                "index_version": 1,
                "code": None,
                "flair": [],
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": model.SUBREDDIT_RULES_SORT_KEY},
                values_to_update={"loading": True},
            )

    def index(self, item: Optional[SubredditRuleTypes], position: int):
        self._data = item

    def write_index(self, adapter: DynamoAdapter, run_info: model.SubredditRulesInfo):
        if self._data is None:
            return

        if self._data.code is None:
            metadata_row: model.SubredditRulesDataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_RULES_SORT_KEY,
                "loading": False,
                "last_updated": get_iso_time_string(),
                "rules": self._data.rules,
                "code": None,
                "index_version": 1,
                "flair": self._data.flair if self._data.flair is not None else [],
            }
        else:
            metadata_row: model.SubredditRulesDataRow = {
                "id": self._partition_key,
                "sort_key": model.SUBREDDIT_RULES_SORT_KEY,
                "loading": False,
                "last_updated": get_iso_time_string(),
                "rules": None,
                "code": self._data.code,
                "index_version": 1,
                "flair": [],
            }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditRulesIndexer(
    IndexRunner[DynamoAdapter, SubredditRuleTypes, model.SubredditRulesInfo]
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
            SubredditRulesDataBuilderTask(self._subreddit_name),
        ]
        self._secret = secret

    def get_initial_run_info(self):
        return model.SubredditRulesInfo(False)

    def get_data_source(
        self, run_info: model.SubredditRulesInfo
    ) -> Optional[Iterator[SubredditRuleTypes]]:
        validator = ContentValidator()
        result = validator.provide_rules_from_script(
            self._subreddit_name, None, self._secret
        )
        flair = get_subreddit_flair(self._subreddit_name, self._secret)
        if "reason" in result:
            result = cast(SubredditAccessError, result)
            return iter([SubredditRuleTypes(None, result["reason"], None)])
        return iter([SubredditRuleTypes(result["subreddit"], None, flair)])
