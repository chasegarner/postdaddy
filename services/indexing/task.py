import abc
from typing import Generic, TypeVar


DataEntry = TypeVar("DataEntry")
RunInfo = TypeVar("RunInfo")
Writer = TypeVar("Writer")


class IndexingTask(Generic[Writer, DataEntry, RunInfo], metaclass=abc.ABCMeta):
    @abc.abstractproperty
    def name(self) -> str:
        raise NotImplementedError

    @abc.abstractproperty
    def failed(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def preindex(self, adapter: Writer) -> None:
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
