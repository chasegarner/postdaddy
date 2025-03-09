import abc
from dataclasses import dataclass, field
from typing import Any, Final, Generic, ReadOnly, TypedDict, TypeVar

DynamoDbBaseTypes = int | str | bool | None
T = TypeVar("T", str, int)


class ExpressionData(TypedDict):
    attribute_names: ReadOnly[dict[str, str]]
    attribute_values: ReadOnly[dict[str, DynamoDbBaseTypes]]
    expression_string: ReadOnly[str]


@dataclass  # Whitelisted
class _AttributeHelper:
    attribute_names: Final[dict[str, str]] = field(default_factory=dict)
    _reverse_name: Final[dict[str, str]] = field(default_factory=dict)
    attribute_values: Final[dict[str, DynamoDbBaseTypes]] = field(default_factory=dict)
    _current_name: int = 0
    _current_value: int = 0

    def get_name(self, name: str):
        return self._get_attribute_name(name)

    def get_pair(self, name: str, value: DynamoDbBaseTypes):
        attribute_name = self._get_attribute_name(name)
        attribute_value = self._get_attribute_value(value)
        return attribute_name, attribute_value

    def get_set(self, name: str, values: list[DynamoDbBaseTypes]):
        attribute_name = self._get_attribute_name(name)
        attribute_values = [self._get_attribute_value(value) for value in values]
        return attribute_name, attribute_values

    def _get_attribute_name(self, attribute_name: str):
        attribute_parts = attribute_name.split(".")

        namespaced_attribute_keys: list[str] = []

        for part in attribute_parts:
            if namespaced_attribute_key := self._reverse_name.get(part):
                namespaced_attribute_keys.append(namespaced_attribute_key)
            else:
                namespaced_attribute_key = f"#a{self._current_name}"
                self.attribute_names[namespaced_attribute_key] = part
                self._reverse_name[part] = namespaced_attribute_key
                self._current_name += 1
                namespaced_attribute_keys.append(namespaced_attribute_key)

        return ".".join(namespaced_attribute_keys)

    def _get_attribute_value(self, value: DynamoDbBaseTypes):
        unique_attribute_key = f":v{self._current_value}"
        self.attribute_values[unique_attribute_key] = value
        self._current_value += 1
        return unique_attribute_key


@dataclass(frozen=True)
class AttributeExistsCondition:
    attribute_name: str

    def build(self, attribute_helper: _AttributeHelper):
        name_key = attribute_helper.get_name(self.attribute_name)
        return f"attribute_exists({name_key})"


@dataclass(frozen=True)
class AttributeNotExistsCondition:
    attribute_name: str

    def build(self, attribute_helper: _AttributeHelper):
        name_key = attribute_helper.get_name(self.attribute_name)
        return f"attribute_not_exists({name_key})"


UnaryExpression = AttributeExistsCondition | AttributeNotExistsCondition


@dataclass(frozen=True)
class BinaryExpressionBase(metaclass=abc.ABCMeta):
    attribute_name: str
    test: DynamoDbBaseTypes

    @property
    @abc.abstractmethod
    def operator(self) -> str:
        raise NotImplementedError

    def build(self, attribute_helper: _AttributeHelper) -> str:
        name_key, value_key = attribute_helper.get_pair(self.attribute_name, self.test)
        return f"{name_key} {self.operator} {value_key}"


class EqExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return "="


class NeExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return "<>"


class LtExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return "<"


class GtExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return ">"


class LteExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return "<="


class GteExpression(BinaryExpressionBase):
    @property
    def operator(self):
        return ">="


BinaryExpression = (
    EqExpression
    | NeExpression
    | LtExpression
    | LteExpression
    | GtExpression
    | GteExpression
)


@dataclass(frozen=True)
class BetweenExpression(Generic[T]):
    attribute_name: str
    min_value: T
    max_value: T

    def build(self, attribute_helper: _AttributeHelper) -> str:
        if self.min_value > self.max_value:
            error_message = (
                "In a between filter, the min value must be less than the max value"
            )
            raise PreconditionError(error_message)

        name_key, value_keys = attribute_helper.get_set(
            self.attribute_name, [self.min_value, self.max_value]
        )
        min_key, max_key = value_keys

        return f"{name_key} BETWEEN {min_key} AND {max_key}"


@dataclass(frozen=True)
class InExpression:
    attribute_name: str
    values: list[DynamoDbBaseTypes]

    def build(self, attribute_helper: _AttributeHelper) -> str:
        name_key, value_keys = attribute_helper.get_set(
            self.attribute_name, self.values
        )
        value_key_expression = ", ".join(value_keys)
        return f"{name_key} IN ({value_key_expression})"


RangeExpression = BetweenExpression[str] | BetweenExpression[int] | InExpression


@dataclass(frozen=True)
class BeginsWithFunctionExpression:
    attribute_name: str
    value: str

    def build(self, attribute_helper: _AttributeHelper) -> str:
        name_key, value_key = attribute_helper.get_pair(self.attribute_name, self.value)
        return f"begins_with ({name_key}, {value_key})"


@dataclass(frozen=True)
class ContainsFunctionExpression(Generic[T]):
    attribute_name: str
    value: T

    def build(self, attribute_helper: _AttributeHelper) -> str:
        name_key, value_key = attribute_helper.get_pair(self.attribute_name, self.value)
        return f"contains ({name_key}, {value_key})"


FunctionExpression = (
    BeginsWithFunctionExpression
    | ContainsFunctionExpression[str]
    | ContainsFunctionExpression[int]
)


@dataclass(frozen=True)
class CompoundExpressionBase(metaclass=abc.ABCMeta):
    filters: list["Expression"]

    @property
    @abc.abstractmethod
    def operator(self) -> str:
        raise NotImplementedError

    def build(self, attribute_helper: _AttributeHelper) -> str:
        if len(self.filters) < 1:
            error_message = "No filters in compound filter"
            raise PreconditionError(error_message)
        if len(self.filters) == 1:
            the_filter = self.filters[0]
            return the_filter.build(attribute_helper)
        return f" {self.operator} ".join(
            f"({filter_.build(attribute_helper)})" for filter_ in self.filters
        )


class OrExpression(CompoundExpressionBase):
    @property
    def operator(self):
        return "OR"


class AndExpression(CompoundExpressionBase):
    @property
    def operator(self):
        return "AND"


CompoundExpression = AndExpression | OrExpression
Expression = (
    UnaryExpression
    | BinaryExpression
    | RangeExpression
    | FunctionExpression
    | CompoundExpression
)


def build_expression(filter_: Expression) -> ExpressionData:
    helper = _AttributeHelper()
    expression_string = filter_.build(helper)
    return {
        "attribute_names": helper.attribute_names,
        "attribute_values": helper.attribute_values,
        "expression_string": expression_string,
    }


class PreconditionError(Exception):
    def __init__(self, reason: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.reason = reason
