from dataclasses import dataclass
from datetime import timedelta
import logging
from typing import (
    Iterator,
    Literal,
    Optional,
    TypeVar,
    TypedDict,
    cast,
)

from indexing.handlers.sources.indexing_bot import (
    get_subreddit_autocomplete_data,
    SubredditAutocompleteV1Entry,
)
from indexing.runner import IndexRunner
from indexing.task import IndexingTask, RunInfoProtocol
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


logger = logging.getLogger(__name__)


T = TypeVar("T")

_AUTOCOMPLETE_SORT_KEY = "ac"
SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE = "sr-ac"


class IndexBotSecret(TypedDict):
    refresh_token: str
    client_secret: str
    client_id: str


class _AutoCompleteResult(TypedDict):
    name: str
    subs: int
    icon: Optional[str]


class AutocompleteDataRow(TypedDict):
    id: str  # "ac_<subreddit_name>"
    sort_key: Literal["ac"]
    last_updated: Optional[str]
    loading: bool
    index_version: int
    results: list[_AutoCompleteResult]


@dataclass
class AutocompleteInfo(RunInfoProtocol):
    done: bool

    def is_non_indexable(self):
        return False


def _make_autocomplete_partition_key(subreddit_name: str):
    return f"ac_{subreddit_name}"


class AutocompleteDataBuilderTask(
    IndexingTask[DynamoAdapter, SubredditAutocompleteV1Entry, AutocompleteInfo]
):
    def __init__(self, _query: str):
        self._query = _query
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

    def preindex(self, adapter: DynamoAdapter, is_first_index: bool):
        if is_first_index:
            metadata_row: AutocompleteDataRow = {
                "id": self._partition_key,
                "sort_key": _AUTOCOMPLETE_SORT_KEY,
                "loading": True,
                "last_updated": None,
                "results": [],
                "index_version": 1,
            }
            adapter.write(metadata_row)
        else:
            adapter.update(
                {"name": "id", "value": self._partition_key},
                {"name": "sort_key", "value": _AUTOCOMPLETE_SORT_KEY},
                values_to_update={"loading": True},
            )

    def index(self, item: SubredditAutocompleteV1Entry, position: int):
        autocomplete_item: _AutoCompleteResult = {
            "name": item["name"],
            "subs": item["numSubscribers"],
            "icon": item["communityIcon"] if item["communityIcon"] != "" else None,
        }
        self._items.append(autocomplete_item)

    def write_index(self, adapter: DynamoAdapter, run_info: AutocompleteInfo):
        metadata_row: AutocompleteDataRow = {
            "id": self._partition_key,
            "sort_key": _AUTOCOMPLETE_SORT_KEY,
            "loading": False,
            "last_updated": get_iso_time_string(),
            "results": self._items,
            "index_version": 1,
        }
        adapter.write(metadata_row)

    def fail(self):
        self._failed = True


class SubredditAutocompleteIndexer(
    IndexRunner[DynamoAdapter, SubredditAutocompleteV1Entry, AutocompleteInfo]
):
    def __init__(
        self, query: str, table_adapter: DynamoAdapter, secret: IndexBotSecret
    ):
        self._query = query.lower()
        self._writer = table_adapter
        self._steps = [
            AutocompleteDataBuilderTask(self._query),
        ]
        self._secret = secret

    def get_initial_run_info(self):
        return AutocompleteInfo(False)

    def get_data_source(
        self, run_info: AutocompleteInfo
    ) -> Optional[Iterator[SubredditAutocompleteV1Entry]]:
        return get_subreddit_autocomplete_data(
            self._query,
            self._secret["refresh_token"],
            self._secret["client_id"],
            self._secret["client_secret"],
        )


class SubredditAutocompleteHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
        secret: Optional[IndexBotSecret],
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter
        self._has_secret = secret is not None

    def get_all_data(self, query: str):
        sanitized_query = _sanitize_subreddit_query(query)

        data_row = self._get_all_data_rows(sanitized_query)

        if incomplete_status := self._index_if_necessary(sanitized_query, data_row):
            return incomplete_status

        if data_row is None:
            return {"status": "pending"}

        return {"status": "ready", "autocomplete": data_row["results"]}

    def _index_if_necessary(
        self,
        query: str,
        data_row: Optional[AutocompleteDataRow],
    ):
        if not data_row:
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            if self._has_secret:
                self._request_indexing(query, first_index=True)
                return {"status": "pending"}
            else:
                return {"status": "unavailable"}

        # If last_updated is non-null in metadata_row, it means a full index has been completed
        if not data_row["last_updated"]:
            return {"status": "pending"}

        if self._has_secret:
            last_updated = get_datetime_from_iso_string(data_row["last_updated"])
            if now() > (last_updated + timedelta(days=3)):
                self._request_indexing(query)

    def _get_all_data_rows(self, query: str):
        result = self._table_adapter.read(
            {"name": "id", "value": _make_autocomplete_partition_key(query)},
            {"name": "sort_key", "value": _AUTOCOMPLETE_SORT_KEY},
        )
        return cast(Optional[AutocompleteDataRow], result)

    def _request_indexing(self, query: str, *, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": SUBREDDIT_AUTOCOMPLETE_QUEUE_EVENT_TYPE,
                "name": query,
                "first_index": first_index,
            }
        )


_PUNCTUATION = r"""!"#$%&()*+,./:;<=>?@[\]^`{|}~- """


def _sanitize_subreddit_query(query: str):
    ascii_only = query.encode("ascii", "ignore").decode("ascii").lower()
    return ascii_only.translate(str.maketrans("", "", _PUNCTUATION))[:20]
