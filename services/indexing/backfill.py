from typing import Literal

import requests


_BASE_URL = "https://api.postdaddy.dev/v1"
InsightPeriod = Literal["all", "year", "month"]


def main():
    _request_insights_backfill("food", "month")
    _request_rules_backfill("food")
    _request_autocomplete_backfill("food")


def _make_url(suffix: str):
    return f"{_BASE_URL}{suffix}"


def _request_insights_backfill(subreddit_name: str, period: InsightPeriod):
    endpoint = _make_url("/public/reddit/data/subreddit/backfill/insights")
    with requests.put(
        endpoint, json={"name": subreddit_name, "period": period}
    ) as response:
        print(response.json())


def _request_rules_backfill(subreddit_name: str):
    endpoint = _make_url("/public/reddit/data/subreddit/backfill/rules")
    with requests.put(endpoint, json={"name": subreddit_name}) as response:
        print(response.json())


def _request_autocomplete_backfill(query: str):
    endpoint = _make_url("/public/reddit/data/subreddit/backfill/autocomplete")
    with requests.put(endpoint, json={"name": query}) as response:
        print(response.json())


if __name__ == "__main__":
    main()
