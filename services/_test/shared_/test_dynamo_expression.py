import pytest

from shared.dynamo_expression import (
    AndExpression,
    BeginsWithFunctionExpression,
    BetweenExpression,
    ContainsFunctionExpression,
    EqExpression,
    GteExpression,
    GtExpression,
    InExpression,
    LteExpression,
    LtExpression,
    NeExpression,
    OrExpression,
    PreconditionError,
    build_expression,
)


def test_eq_expression():
    expression = EqExpression("name", "John")
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 = :v0"
    assert result["attribute_names"] == {"#a0": "name"}
    assert result["attribute_values"] == {":v0": "John"}


def test_ne_expression():
    expression = NeExpression("age", 30)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 <> :v0"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 30}


def test_lt_expression():
    expression = LtExpression("age", 30)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 < :v0"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 30}


def test_lte_expression():
    expression = LteExpression("age", 30)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 <= :v0"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 30}


def test_gt_expression():
    expression = GtExpression("age", 30)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 > :v0"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 30}


def test_gte_expression():
    expression = GteExpression("age", 30)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 >= :v0"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 30}


def test_between_expression():
    expression = BetweenExpression("age", 25, 35)
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 BETWEEN :v0 AND :v1"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 25, ":v1": 35}


def test_between_expression_precondition_error():
    with pytest.raises(PreconditionError):
        expression = BetweenExpression("age", 35, 25)
        build_expression(expression)


def test_in_expression():
    expression = InExpression("age", [25, 30, 35])
    result = build_expression(expression)
    assert result["expression_string"] == "#a0 IN (:v0, :v1, :v2)"
    assert result["attribute_names"] == {"#a0": "age"}
    assert result["attribute_values"] == {":v0": 25, ":v1": 30, ":v2": 35}


def test_begins_with_function_expression():
    expression = BeginsWithFunctionExpression("name", "J")
    result = build_expression(expression)
    assert result["expression_string"] == "begins_with (#a0, :v0)"
    assert result["attribute_names"] == {"#a0": "name"}
    assert result["attribute_values"] == {":v0": "J"}


def test_contains_function_expression():
    expression = ContainsFunctionExpression("skills", "Python")
    result = build_expression(expression)
    assert result["expression_string"] == "contains (#a0, :v0)"
    assert result["attribute_names"] == {"#a0": "skills"}
    assert result["attribute_values"] == {":v0": "Python"}


def test_and_expression():
    expression1 = EqExpression("name", "John")
    expression2 = GtExpression("age", 30)
    compound_expression = AndExpression([expression1, expression2])
    result = build_expression(compound_expression)
    assert result["expression_string"] == "(#a0 = :v0) AND (#a1 > :v1)"
    assert result["attribute_names"] == {"#a0": "name", "#a1": "age"}
    assert result["attribute_values"] == {":v0": "John", ":v1": 30}


def test_or_expression():
    expression1 = EqExpression("name", "John")
    expression2 = GtExpression("age", 30)
    compound_expression = OrExpression([expression1, expression2])
    result = build_expression(compound_expression)
    assert result["expression_string"] == "(#a0 = :v0) OR (#a1 > :v1)"
    assert result["attribute_names"] == {"#a0": "name", "#a1": "age"}
    assert result["attribute_values"] == {":v0": "John", ":v1": 30}
