import abc
from collections.abc import Callable
from typing import ReadOnly, TypedDict

from indexing.handlers.operations.words import WordAnalysis, WordFrequency
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string


class WordAnalysisRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    top_words: ReadOnly[list[WordFrequency]]
    seen: ReadOnly[int]
    last_updated: ReadOnly[str]
    failed: ReadOnly[bool]
    index_version: ReadOnly[int]


class BaseWordAnalysisTask(
    IndexingTask[DynamoAdapter, DataEntry, RunInfo], metaclass=abc.ABCMeta
):
    def __init__(
        self, partition_key: str, sort_key: str, body_getter: Callable[[DataEntry], str]
    ):
        self._partition_key = partition_key
        self._sort_key = sort_key
        self._body_getter = body_getter
        self._word_analysis = WordAnalysis()
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._word_analysis.analyze_body(self._body_getter(item))

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            top_words = []
            seen = 0
        else:
            top_words = self._word_analysis.get_word_frequencies(0.02)
            seen = self._word_analysis.seen
        row: WordAnalysisRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "top_words": top_words,
            "seen": seen,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True
