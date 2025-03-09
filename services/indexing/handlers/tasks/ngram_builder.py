import abc
from collections.abc import Callable
from typing import ReadOnly, TypedDict

from indexing.handlers.operations.ngrams import NGram, NGramGenerator
from indexing.task import DataEntry, IndexingTask, RunInfo
from shared.aws.dynamo import DynamoAdapter
from shared.date import get_iso_time_string


class NGramsRow(TypedDict):
    id: ReadOnly[str]
    sort_key: ReadOnly[str]
    two_grams: ReadOnly[list[NGram]]
    three_grams: ReadOnly[list[NGram]]
    four_grams: ReadOnly[list[NGram]]
    five_grams: ReadOnly[list[NGram]]
    six_grams: ReadOnly[list[NGram]]
    last_updated: ReadOnly[str]
    failed: ReadOnly[bool]
    index_version: ReadOnly[int]


class BaseNGramTask(
    IndexingTask[DynamoAdapter, DataEntry, RunInfo], metaclass=abc.ABCMeta
):
    def __init__(
        self, partition_key: str, sort_key: str, body_getter: Callable[[DataEntry], str]
    ):
        self._partition_key = partition_key
        self._sort_key = sort_key
        self._body_getter = body_getter
        self._ngram_generator = NGramGenerator()
        self._failed = False

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        pass

    def index(self, item: DataEntry, position: int):
        self._ngram_generator.add_sentence(self._body_getter(item))

    def write_index(self, adapter: DynamoAdapter, run_info: RunInfo):
        if self.failed or run_info.is_non_indexable():
            two_grams = []
            three_grams = []
            four_grams = []
            five_grams = []
            six_grams = []
        else:
            grams = self._ngram_generator.compute_ngrams()
            two_grams = grams[2]
            three_grams = grams[3]
            four_grams = grams[4]
            five_grams = grams[5]
            six_grams = grams[6]
        row: NGramsRow = {
            "id": self._partition_key,
            "sort_key": self._sort_key,
            "two_grams": two_grams,
            "three_grams": three_grams,
            "four_grams": four_grams,
            "five_grams": five_grams,
            "six_grams": six_grams,
            "last_updated": get_iso_time_string(),
            "index_version": 1,
            "failed": self.failed,
        }
        adapter.write(row)

    def fail(self):
        self._failed = True
