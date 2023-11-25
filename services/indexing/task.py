import abc
from typing import Generic, TypeVar


class RunInfoProtocol(metaclass=abc.ABCMeta):
    @abc.abstractmethod
    def is_non_indexable(self) -> bool:
        raise NotImplementedError


DataEntry = TypeVar("DataEntry")
RunInfo = TypeVar("RunInfo", bound=RunInfoProtocol)
Writer = TypeVar("Writer")


class IndexingTask(Generic[Writer, DataEntry, RunInfo], metaclass=abc.ABCMeta):
    @property
    @abc.abstractmethod
    def name(self) -> str:
        raise NotImplementedError

    @property
    @abc.abstractmethod
    def failed(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def preindex(self, adapter: Writer, *, is_first_index: bool) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def index(self, item: DataEntry, position: int) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def write_index(self, adapter: Writer, run_info: RunInfo) -> None:
        raise NotImplementedError

    @abc.abstractmethod
    def fail(self) -> None:
        raise NotImplementedError
