import abc
from typing import ReadOnly, TypedDict
import uuid

from shared.aws.dynamo import DynamoAdapter


class UniquenessTestRow(TypedDict):
    id: ReadOnly[str]


class IdBuilder(metaclass=abc.ABCMeta):
    def get_unique_id(self) -> str:
        return self._get_unique_id()

    @abc.abstractmethod
    def _get_unique_id(self) -> str:
        raise NotImplementedError


class UuidIdBuilder(IdBuilder):
    def _get_unique_id(self) -> str:
        return str(uuid.uuid4())


class VerifiedUniqueUuidBuilder(IdBuilder):
    def __init__(self, table_adapter: DynamoAdapter):
        self._table_adapter = table_adapter

    def _get_unique_id(self) -> str:
        while True:
            id_ = str(uuid.uuid4())
            if self._is_unique(id_):
                self._write_id(id_)
                return id_

    def _is_unique(self, id_: str) -> bool:
        return not self._table_adapter.read({"name": "id", "value": f"unique_{id_}"})

    def _write_id(self, id_: str):
        self._table_adapter.write({"id": f"unique_{id_}"})
