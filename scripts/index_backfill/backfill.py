import abc
from argparse import ArgumentParser
import hashlib
import hmac
import json
import pathlib
import time
import os
import sys
from typing import Any, Generic, Iterable, Literal, TypeVar, TypedDict, cast, get_args

from loguru import logger
import requests


InsightPeriod = Literal["all", "year", "month"]
Stage = Literal["dev", "beta", "prod"]
BackfillType = Literal["insights", "rules", "autocomplete"]
IndexStatus = Literal["ready", "pending", "failed", "unavailable"]

T = TypeVar("T")


class BackfillArguments(TypedDict):
    stage: Stage
    type: BackfillType
    period: InsightPeriod
    source: pathlib.Path


BASE_URLS: dict[Stage, str] = {
    "dev": "https://api.postdaddy.dev/v1",
    "beta": "https://api.pdapp-beta.xyz/v1",
    "prod": "https://api.postdaddy.com/v1",
}
BACKFILL_TYPES = get_args(BackfillType)
INSIGHT_PERIODS = get_args(InsightPeriod)
STAGES = get_args(Stage)
MAX_RETRY_COUNT = 5
DEFAULT_PAUSE_TIME_BETWEEN_ITEMS_IN_SECONDS = 1
DEFALT_PAUSE_TIME_BETWEEN_REQUESTS_IN_SECONDS = 5

try:
    SECRET_KEY = os.environ["POSTDADDY_ADMIN_SECRET_KEY"]
except KeyError:
    sys.exit("Missing admin API secret in environmental variables")

logger.add("backfill_{time}.log")


def main():
    args = _parse_args()
    base_url = BASE_URLS[args["stage"]]

    data = _load_file_source(args["source"])

    match args["type"]:
        case "insights":
            backfiller = InsightsBackfiller(base_url, args["period"])
        case "rules":
            backfiller = RulesBackfiller(base_url)
        case "autocomplete":
            backfiller = AutocompleteBackfiller(base_url)
        case _:
            return

    success = backfiller.run(data)

    if success:
        logger.info("Successfully backfilled {} items!", len(data))


def _load_file_source(source_data_path: pathlib.Path) -> list[str]:
    try:
        with open(source_data_path, mode="r") as file_handle:
            data = file_handle.read()
    except FileNotFoundError:
        raise RuntimeError(f'File "{source_data_path}" does not exist')

    if source_data_path.suffix == ".json":
        json_data = json.loads(data)
        if not isinstance(json_data, list):
            raise RuntimeError("Source data is not a list")
        for item in json_data:
            if not isinstance(item, str):
                raise RuntimeError("Not all source data has a string type")
        return json_data

    return [item for item in data.strip().splitlines() if item.strip() != ""]


def _parse_args() -> BackfillArguments:
    parser = ArgumentParser()
    parser.add_argument(
        "--stage",
        required=True,
        choices=STAGES,
        help="stage for which to populate data",
    )
    parser.add_argument(
        "--type",
        required=True,
        choices=BACKFILL_TYPES,
        help="type of backfill to perform",
    )
    parser.add_argument(
        "--period",
        required=False,
        default="year",
        choices=INSIGHT_PERIODS,
        help='period to request (only used if type is "insights")',
    )
    parser.add_argument(
        "--source", required=True, type=lambda value: pathlib.Path(value)
    )
    return cast(BackfillArguments, vars(parser.parse_args()))


class Backfiller(Generic[T], metaclass=abc.ABCMeta):
    URL_SUFFIX: str

    def __init__(self, base_url: str):
        self._base_url = base_url

    @property
    def _endpoint(self):
        return f"{self._base_url}{self.URL_SUFFIX}"

    def run(self, source: Iterable[T]):
        for item in source:
            logger.info('Running item "{}"', item)
            succeeded = self._run_item(item)
            if not succeeded:
                logger.error('Backfill failed for item "{}"; stopping', item)
                return False
            time.sleep(DEFAULT_PAUSE_TIME_BETWEEN_ITEMS_IN_SECONDS)
        return True

    def _run_item(self, request_data: T):
        logger.info('Running request for data "{}"', request_data)
        retry_count = 0
        while retry_count < MAX_RETRY_COUNT:
            try:
                result = self._request(request_data)
            except RetryableError as e:
                retry_count += 1
                time.sleep(e.retry_interval_in_seconds)
                continue
            except NonRetryableError:
                return False
            except Exception:
                logger.exception(
                    'Unhandled exception in backfiller while processing item "{}"; raising',
                    request_data,
                )
                raise

            if result == "ready":
                return True

            time.sleep(DEFALT_PAUSE_TIME_BETWEEN_REQUESTS_IN_SECONDS)

        logger.error(
            'Indexing failed for item "{}"; too many failed attempts', request_data
        )
        return False

    @abc.abstractmethod
    def _request(self, request_data: T) -> IndexStatus:
        raise NotImplementedError


class InsightsBackfiller(Backfiller[str]):

    URL_SUFFIX = "/admin/reddit/data/subreddit/backfill/insights"

    def __init__(self, base_url: str, period: InsightPeriod):
        super().__init__(base_url)
        self._period = period

    def _request(self, request_data: str):
        response = _run_request(
            self._endpoint, {"name": request_data, "period": self._period}
        )
        try:
            return response.json()["status"]
        except KeyError:
            error_string = f'"status" field not found in insights response; HTTP {response.status_code}'
            logger.error("{}; {}", error_string, response.text)
            raise NonRetryableError(error_string)


class RulesBackfiller(Backfiller[str]):

    URL_SUFFIX = "/admin/reddit/data/subreddit/backfill/rules"

    def _request(self, request_data: str):
        response = _run_request(self._endpoint, {"name": request_data})
        try:
            data = response.json()
            nsfw = data["nsfw"]["status"]
            sfw = data["sfw"]["status"]
            if nsfw == "pending" or sfw == "pending":
                return "pending"
            return nsfw
        except KeyError:
            error_string = f'"status" field not found in rules response; HTTP {response.status_code}'
            logger.error("{}; {}", error_string, response.text)
            raise NonRetryableError(error_string)


class AutocompleteBackfiller(Backfiller[str]):

    URL_SUFFIX = "/admin/reddit/data/subreddit/backfill/autocomplete"

    def _request(self, request_data: str):
        response = _run_request(self._endpoint, {"name": request_data})
        try:
            return response.json()["status"]
        except KeyError:
            error_string = f'"status" field not found in autocomplete response; HTTP {response.status_code}'
            logger.error("{}; {}", error_string, response.text)
            raise NonRetryableError(error_string)


def _run_request(endpoint: str, data: dict[str, Any]):
    raw_body = json.dumps(data)
    signature = _generate_hmac(SECRET_KEY, raw_body)
    with requests.put(
        endpoint, params=data, headers={"Authorization": signature}
    ) as response:
        try:
            return response
        except requests.exceptions.ConnectionError:
            error_string = f'Error connecting to endpoint "{endpoint}"'
            logger.exception(error_string)
            raise RetryableError(error_string, 20)
        except requests.exceptions.RequestException:
            error_string = f'Request to endpoint "{endpoint}" failed'
            logger.exception(error_string)
            raise RetryableError(error_string, 20)


def _generate_hmac(secret_key: str, message: str):
    return hmac.new(
        secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256
    ).hexdigest()


class RetryableError(RuntimeError):
    def __init__(
        self, message: str, retry_interval_in_seconds: int, *args: Any, **kwargs: Any
    ):
        super().__init__(*args, **kwargs)
        self.message = message
        self.retry_interval_in_seconds = retry_interval_in_seconds


class NonRetryableError(RuntimeError):
    def __init__(self, message: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.message = message


if __name__ == "__main__":
    main()
