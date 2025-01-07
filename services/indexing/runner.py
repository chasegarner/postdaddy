import abc
from collections.abc import Iterator
import logging
from typing import Final, Generic

from indexing.task import DataEntry, IndexingTask, RunInfo, Writer

logger: Final = logging.getLogger(__name__)


class IndexRunner(Generic[Writer, DataEntry, RunInfo], metaclass=abc.ABCMeta):
    _steps: list[IndexingTask[Writer, DataEntry, RunInfo]]
    _writer: Writer

    @abc.abstractmethod
    def get_initial_run_info(self) -> RunInfo:
        raise NotImplementedError

    @abc.abstractmethod
    def get_data_source(self, run_info: RunInfo) -> Iterator[DataEntry] | None:
        raise NotImplementedError

    def run(self, *, is_first_index: bool):
        self._preindex(is_first_index=is_first_index)
        run_info = self._index()
        self._postindex(run_info)

    def _preindex(self, *, is_first_index: bool):
        for step in self._steps:
            try:
                step.preindex(self._writer, is_first_index=is_first_index)
            except Exception:
                logger.exception(
                    "Preindex action failed for indexing step named [%s]", step.name
                )
                step.fail()

    def _index(self):
        info = self.get_initial_run_info()
        source = self.get_data_source(info)

        if source:
            for index, listing in enumerate(source):
                self._index_one(listing, index)

        return info

    def _index_one(self, entry: DataEntry, position: int):
        for step in self._steps:
            if step.failed:
                continue
            try:
                step.index(entry, position)
            except Exception:
                logger.exception(
                    "Index action failed for indexing step named [%s] on item in position #[%d]",
                    step.name,
                    position,
                )
                step.fail()

    def _postindex(self, info: RunInfo):
        for step in self._steps:
            try:
                step.write_index(self._writer, info)
            except Exception:
                logger.exception(
                    "Write index operation failed for step named [%s]; this may the index in an inconsistent state",
                    step.name,
                )
