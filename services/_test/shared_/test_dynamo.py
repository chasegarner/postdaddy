from shared import dynamo, dynamo_filter


def test_filter_builder():
    expression = dynamo_filter.build_filter_expression(
        dynamo_filter.AndFilter(
            [
                dynamo_filter.EqFilter("account", "chasegarner"),
                dynamo_filter.EqFilter("contents.subreddit", "apple"),
            ]
        )
    )
    assert expression.attribute_names == {"#a0": "account", "#a1": "contents.subreddit"}
    assert expression.attribute_values == {
        ":v0": "chasegarner",
        ":v1": "apple",
    }
    assert expression.expression_string == "(#a0 = :v0) AND (#a1 = :v1)"


def test_filter_builder2():
    attributes, expression = dynamo.build_filter_expression(
        [
            {
                "condition": "OR",
                "property_name": "account",
                "values": [],
            },
            {
                "condition": "OR",
                "property_name": "contents.subreddit",
                "values": ["apple"],
            },
        ]
    )
    assert attributes == {
        ":xapple": "apple",
    }
    assert expression == "(contents.subreddit = :xapple)"


def test_filter_builder3():
    attributes, expression = dynamo.build_filter_expression(
        [
            {
                "condition": "OR",
                "property_name": "account",
                "values": ["chasegarner"],
            },
            {"condition": "OR", "property_name": "contents.subreddit", "values": []},
        ]
    )
    assert attributes == {
        ":xchasegarner": "chasegarner",
    }
    assert expression == "(account = :xchasegarner)"


def test_filter_builder4():
    attributes, expression = dynamo.build_filter_expression(
        [
            {
                "condition": "OR",
                "property_name": "account",
                "values": ["chasegarner", "jakegarner"],
            },
            {
                "condition": "OR",
                "property_name": "contents.subreddit",
                "values": ["apple", "microsoft"],
            },
        ]
    )
    assert attributes == {
        ":xchasegarner": "chasegarner",
        ":xjakegarner": "jakegarner",
        ":xapple": "apple",
        ":xmicrosoft": "microsoft",
    }
    assert (
        expression
        == "(account = :xchasegarner OR account = :xjakegarner) AND (contents.subreddit = :xapple OR contents.subreddit = :xmicrosoft)"
    )


def test_filter_builder5():
    attributes, expression = dynamo.build_filter_expression(
        [
            {
                "condition": "OR",
                "property_name": "account",
                "values": [],
            },
            {"condition": "OR", "property_name": "contents.subreddit", "values": []},
        ]
    )
    assert attributes == {}
    assert expression == ""
