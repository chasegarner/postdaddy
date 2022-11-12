from shared import dynamo_filter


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
    expression = dynamo_filter.build_filter_expression(
        dynamo_filter.AndFilter(
            [
                dynamo_filter.OrFilter(
                    [
                        dynamo_filter.EqFilter("account", account)
                        for account in ["chasegarner", "jakegarner"]
                    ]
                ),
                dynamo_filter.OrFilter(
                    [
                        dynamo_filter.EqFilter("contents.subreddit", subreddit)
                        for subreddit in ["apple", "microsoft"]
                    ]
                ),
            ]
        )
    )
    assert expression.attribute_values == {
        ":v0": "chasegarner",
        ":v1": "jakegarner",
        ":v2": "apple",
        ":v3": "microsoft",
    }
    assert (
        expression.expression_string
        == "((#a0 = :v0) OR (#a0 = :v1)) AND ((#a1 = :v2) OR (#a1 = :v3))"
    )
