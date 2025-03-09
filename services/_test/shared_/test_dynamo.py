from shared.aws import dynamo_expression


def test_filter_builder():
    expression = dynamo_expression.build_expression(
        dynamo_expression.AndExpression(
            [
                dynamo_expression.EqExpression("account", "chasegarner"),
                dynamo_expression.EqExpression("contents.subreddit", "apple"),
            ]
        )
    )
    assert expression["attribute_names"] == {
        "#a0": "account",
        "#a1": "contents",
        "#a2": "subreddit",
    }
    assert expression["attribute_values"] == {
        ":v0": "chasegarner",
        ":v1": "apple",
    }
    assert expression["expression_string"] == "(#a0 = :v0) AND (#a1.#a2 = :v1)"


def test_filter_builder2():
    expression = dynamo_expression.build_expression(
        dynamo_expression.AndExpression(
            [
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("account", account)
                        for account in ["chasegarner", "jakegarner"]
                    ]
                ),
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("contents.subreddit", subreddit)
                        for subreddit in ["apple", "microsoft"]
                    ]
                ),
            ]
        )
    )
    assert expression["attribute_values"] == {
        ":v0": "chasegarner",
        ":v1": "jakegarner",
        ":v2": "apple",
        ":v3": "microsoft",
    }
    assert (
        expression["expression_string"]
        == "((#a0 = :v0) OR (#a0 = :v1)) AND ((#a1.#a2 = :v2) OR (#a1.#a2 = :v3))"
    )
