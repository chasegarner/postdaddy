import abc
import logging
from typing import Generic, Iterator, Optional, TypeVar

from indexing.task import IndexingTask


DataEntry = TypeVar("DataEntry")
RunInfo = TypeVar("RunInfo")
Writer = TypeVar("Writer")

logger = logging.getLogger(__name__)


class IndexRunner(Generic[Writer, DataEntry, RunInfo], metaclass=abc.ABCMeta):
    @abc.abstractproperty
    def steps(self) -> list[IndexingTask[Writer, DataEntry, RunInfo]]:
        raise NotImplementedError

    @abc.abstractproperty
    def writer(self) -> Writer:
        raise NotImplementedError

    @abc.abstractmethod
    def get_initial_run_info() -> RunInfo:
        raise NotImplementedError

    @abc.abstractmethod
    def get_data_source(self, run_info: RunInfo) -> Optional[Iterator[DataEntry]]:
        raise NotImplementedError

    def run(self):
        self._preindex()
        run_info = self._index()
        self._postindex(run_info)

    def _preindex(self):
        for step in self.steps:
            try:
                step.preindex(self.writer)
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
        for step in self.steps:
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
        for step in self.steps:
            try:
                step.write_index(self.writer, info)
            except Exception:
                logger.exception(
                    "Write index operation failed for step named [%s]; this may the index in an inconsistent state",
                    step.name,
                )
