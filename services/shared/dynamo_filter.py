import abc
from dataclasses import dataclass
from typing import (
    Union,
)


from shared.error import PreconditionError


DynamoDbBaseTypes = Union[int, str, bool, None]


@dataclass
class FilterExpression:
    attribute_names: dict[str, str]
    attribute_values: dict[str, DynamoDbBaseTypes]
    expression_string: str


@dataclass
class _AttributeHelper:
    def __init__(self):
        self.attribute_names: dict[str, str] = {}
        self._reverse_name: dict[str, str] = {}
        self.attribute_values: dict[str, DynamoDbBaseTypes] = {}
        self._current_name = 0
        self._current_value = 0

    def get_pair(self, name: str, value: DynamoDbBaseTypes):
        attribute_name = self._get_attribute_name(name)
        attribute_value = self._get_attribute_value(value)
        return attribute_name, attribute_value

    def _get_attribute_name(self, attribute_name: str):
        if namespaced_attribute_key := self._reverse_name.get(attribute_name):
            return namespaced_attribute_key
        namespaced_attribute_key = f"#a{self._current_name}"
        self.attribute_names[namespaced_attribute_key] = attribute_name
        self._reverse_name[attribute_name] = namespaced_attribute_key
        self._current_name += 1
        return namespaced_attribute_key

    def _get_attribute_value(self, value: DynamoDbBaseTypes):
        unique_attribute_key = f":v{self._current_value}"
        self.attribute_values[unique_attribute_key] = value
        self._current_value += 1
        return unique_attribute_key


@dataclass
class BinaryFilterBase(metaclass=abc.ABCMeta):
    attribute_name: str
    test: DynamoDbBaseTypes

    @abc.abstractproperty
    def operator(self) -> str:
        raise NotImplementedError

    def build(self, attribute_helper: _AttributeHelper):
        name_key, value_key = attribute_helper.get_pair(self.attribute_name, self.test)
        return f"{name_key} {self.operator} {value_key}"


class EqFilter(BinaryFilterBase):
    @property
    def operator(self):
        return "="


class NeFilter(BinaryFilterBase):
    @property
    def operator(self):
        return "<>"


class LtFilter(BinaryFilterBase):
    @property
    def operator(self):
        return "<"


class GtFilter(BinaryFilterBase):
    @property
    def operator(self):
        return ">"


class LteFilter(BinaryFilterBase):
    @property
    def operator(self):
        return "<="


class GteFilter(BinaryFilterBase):
    @property
    def operator(self):
        return ">="


# class DynamoBetweenFilter:
#     attribute_name: str
#     min_value: Union[int, str]

#     def build(self, attributes: dict[str, DynamoDbBaseTypes]) -> str:
#         pass


# @dataclass
# class DynamoInFilter:
#     attribute_name: str
#     values: list[DynamoDbBaseTypes]

#     def build(self, attributes: dict[str, DynamoDbBaseTypes]) -> str:
#         pass


BinaryFilter = Union[
    EqFilter,
    NeFilter,
    LtFilter,
    LteFilter,
    GtFilter,
    GteFilter,
    # DynamoBetweenFilter,
    # DynamoInFilter,
]


@dataclass
class CompoundFilterBase(metaclass=abc.ABCMeta):
    filters: list["Filter"]

    @abc.abstractproperty
    def operator(self) -> str:
        raise NotImplementedError

    def build(self, attribute_helper: _AttributeHelper):
        if len(self.filters) < 2:
            raise PreconditionError("Bad number of filters in a compound filter")
        return f" {self.operator} ".join(
            f"({filter.build(attribute_helper)})" for filter in self.filters
        )


class OrFilter(CompoundFilterBase):
    @property
    def operator(self):
        return "OR"


class AndFilter(CompoundFilterBase):
    @property
    def operator(self):
        return "AND"


CompoundFilter = Union[AndFilter, OrFilter]
Filter = Union[BinaryFilter, CompoundFilter]


def build_filter_expression(filter: Filter):
    helper = _AttributeHelper()
    expression_string = filter.build(helper)
    return FilterExpression(
        helper.attribute_names, helper.attribute_values, expression_string
    )
