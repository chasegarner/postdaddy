from collections.abc import Callable
from dataclasses import KW_ONLY, dataclass
from datetime import timedelta
import logging
from typing import Final, Literal, ReadOnly, TypedDict, TypeVar, cast

from indexing.handlers.sources.error import StopIndexing
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.aws.dynamo import DynamoAdapter
from shared.aws.sqs import SqsAdapter
from shared.date import get_datetime_from_iso_string, get_iso_time_string, now
from shared.reddit.client import (
    RedditAutocompleteV1Entry,
    RedditClient,
    RedditPermissionsError,
    RedditServiceUnavaliableError,
)

logger: Final = logging.getLogger(__name__)


T = TypeVar("T")

_AUTOCOMPLETE_SFW_SORT_KEY: Final = "sfw"
_AUTOCOMPLETE_NSFW_SORT_KEY: Final = "nsfw"
SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE: Final = "sr-ac"


class _AutoCompleteResult(TypedDict):
    name: ReadOnly[str]
    subs: ReadOnly[int]
    icon: ReadOnly[str | None]


class AutocompleteDataRow(TypedDict):
    id: ReadOnly[str]  # "ac_sr_<subreddit_name>"
    sort_key: ReadOnly[Literal["sfw", "nsfw"]]
    last_updated: ReadOnly[str | None]
    last_attempt: ReadOnly[str | None]
    index_version: ReadOnly[int]
    results: ReadOnly[list[_AutoCompleteResult]]


@dataclass(frozen=True)
class AutocompleteInfo(RunInfoProtocol):
    _: KW_ONLY
    done: bool

    def is_non_indexable(self):
        return False


def _make_autocomplete_partition_key(subreddit_name: str):
    return f"ac_sr_{subreddit_name}"


class AutocompleteDataBuilderTask(
    IndexingTask[DynamoAdapter, RedditAutocompleteV1Entry, AutocompleteInfo]
):
    def __init__(self, _query: str, *, nsfw: bool):
        self._query = _query
        self._nsfw = nsfw
        self._failed = False
        self._items: list[_AutoCompleteResult] = []

    @property
    def _partition_key(self):
        return _make_autocomplete_partition_key(self._query)

    @property
    def name(self):
        return f'Autocomplete Task for "{self._query}"'

    @property
    def failed(self):
        return self._failed

    def preindex(self, adapter: DynamoAdapter, *, is_first_index: bool):
        sort_key = (
            _AUTOCOMPLETE_NSFW_SORT_KEY if self._nsfw else _AUTOCOMPLETE_SFW_SORT_KEY
        )
        if is_first_index:
            metadata_row: AutocompleteDataRow = {
                "id": self._partition_key,
                "sort_key": sort_key,
                "last_updated": None,
                "results": [],
                "index_version": 1,
                "last_attempt": get_iso_time_string(),
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": sort_key},
                values_to_update={"last_attempt": get_iso_time_string()},
            )

    def index(self, item: RedditAutocompleteV1Entry, position: int):
        autocomplete_item: _AutoCompleteResult = {
            "name": item["name"],
            "subs": item["numSubscribers"],
            "icon": item["communityIcon"] if item["communityIcon"] != "" else None,
        }
        self._items.append(autocomplete_item)

    def write_index(self, adapter: DynamoAdapter, run_info: AutocompleteInfo):
        metadata_row: AutocompleteDataRow = {
            "id": self._partition_key,
            "sort_key": (
                _AUTOCOMPLETE_NSFW_SORT_KEY
                if self._nsfw
                else _AUTOCOMPLETE_SFW_SORT_KEY
            ),
            "last_updated": get_iso_time_string(),
            "results": self._items,
            "index_version": 1,
            "last_attempt": None,
        }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditAutocompleteIndexer(
    IndexRunner[DynamoAdapter, RedditAutocompleteV1Entry, AutocompleteInfo]
):
    def __init__(
        self,
        query: str,
        table_adapter: DynamoAdapter,
        client: RedditClient,
        access_token: str,
        *,
        nsfw: bool,
    ):
        self._query = query.lower()
        self._nsfw = nsfw
        self._writer = table_adapter
        self._steps = [
            AutocompleteDataBuilderTask(self._query, nsfw=self._nsfw),
        ]
        self._access_token = access_token
        self._client = client

    def get_initial_run_info(self):
        return AutocompleteInfo(done=False)

    def get_data_source(self, run_info: AutocompleteInfo):
        try:
            entries = self._client.autocomplete_subreddit_names(
                self._access_token, self._query, nsfw=self._nsfw
            )
        except (RedditPermissionsError, RedditServiceUnavaliableError):
            raise StopIndexing
        return iter(entries["subreddits"])


class PendingSubredditAutocompleteResponse(TypedDict):
    status: Literal["pending"]


class ReadySubredditAutocompleteResponse(TypedDict):
    status: Literal["ready"]
    autocomplete: list[_AutoCompleteResult]


class UnavailableSubredditAutocompleteResponse(TypedDict):
    status: Literal["unavailable"]


SubredditAutocompleteResponse = (
    PendingSubredditAutocompleteResponse
    | ReadySubredditAutocompleteResponse
    | UnavailableSubredditAutocompleteResponse
)


class SubredditAutocompleteHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
        *,
        has_indexing_account: bool,
        has_sfw_indexing_account: bool,
        allow_new_indexing: bool,
        get_indexing_period: Callable[[], timedelta],
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter
        self._has_indexing_account = has_indexing_account
        self._has_sfw_indexing_account = has_sfw_indexing_account
        self._allow_new_indexing = allow_new_indexing
        self._get_indexing_period = get_indexing_period

    def get_all_data(self, query: str, *, nsfw: bool) -> SubredditAutocompleteResponse:
        sanitized_query = _sanitize_subreddit_query(query)

        data_row = self._get_all_data_rows(sanitized_query, nsfw=nsfw)

        if incomplete_status := self._index_if_necessary(
            sanitized_query, nsfw=nsfw, data_row=data_row
        ):
            return incomplete_status

        # Redundant, but makes type-checking work
        if data_row is None:
            return {"status": "pending"}

        return {"status": "ready", "autocomplete": data_row["results"]}

    def _index_if_necessary(
        self,
        query: str,
        *,
        nsfw: bool,
        data_row: AutocompleteDataRow | None,
    ) -> (
        PendingSubredditAutocompleteResponse
        | UnavailableSubredditAutocompleteResponse
        | None
    ):
        has_account = (nsfw and self._has_indexing_account) or (
            not nsfw and self._has_sfw_indexing_account
        )
        if not data_row:
            if has_account and self._allow_new_indexing:
                self._request_indexing(query, nsfw=nsfw, first_index=True)
                return {"status": "pending"}
            else:
                return {"status": "unavailable"}

        if not self._allow_new_indexing:
            return None

        indexing_allowed_by_time = True
        if last_attempt := data_row["last_attempt"]:
            last_attempt_dt = get_datetime_from_iso_string(last_attempt)
            if now() < (last_attempt_dt + timedelta(minutes=5)):
                indexing_allowed_by_time = False
                if data_row["last_updated"] is None:
                    return {"status": "pending"}

        if indexing_allowed_by_time and has_account:
            if data_row["last_updated"] is None:
                self._request_indexing(query, nsfw=nsfw)
            else:
                last_updated = get_datetime_from_iso_string(data_row["last_updated"])
                # TODO: Three days is excessive because new subreddits can be created any time
                if now() > (last_updated + self._get_indexing_period()):
                    self._request_indexing(query, nsfw=nsfw)

        return None

    def _get_all_data_rows(self, query: str, *, nsfw: bool):
        result = self._table_adapter.read(
            {"name": "id", "value": _make_autocomplete_partition_key(query)},
            {
                "name": "sort_key",
                "value": (
                    _AUTOCOMPLETE_NSFW_SORT_KEY if nsfw else _AUTOCOMPLETE_SFW_SORT_KEY
                ),
            },
        )
        return cast(AutocompleteDataRow | None, result)

    def _request_indexing(self, query: str, *, nsfw: bool, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE,
                "name": query,
                "nsfw": nsfw,
                "first_index": first_index,
            },
        )


_PUNCTUATION: Final = r"""!"#$%&()*+,./:;<=>?@[\]^`{|}~- """


def _sanitize_subreddit_query(query: str):
    ascii_only = query.encode("ascii", "ignore").decode("ascii").lower()
    return ascii_only.translate(str.maketrans("", "", _PUNCTUATION))[:20]
