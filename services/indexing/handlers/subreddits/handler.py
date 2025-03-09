from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
import logging
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, TypeVar, cast

from indexing.best import (
    BestTimeCondensed,
    get_best_time_for_each_weekday,
    get_n_best_times_for_each_weekday,
    get_ten_best_time_offsets,
)
from indexing.handlers.sources import raw_subreddit
from indexing.handlers.sources.error import StopIndexing
from indexing.handlers.subreddits.aggregate.model import (
    AGGREGATE_STATUS_SORT_KEY,
    BEST_TIMES_SORT_KEY,
    CREATOR_STATS_SORT_KEY,
    SUBREDDIT_QUEUE_EVENT_TYPE,
    TITLE_ANALYSIS_SORT_KEY,
    TITLE_NGRAMS_SORT_KEY,
    TOP_LISTINGS_SORT_KEY,
    SubredditAggregateStatusRow,
    make_subreddit_partition_key,
)
from indexing.handlers.subreddits.metadata.model import (
    LATEST_SUBREDDIT_METADATA_ROW_VERSION,
    SUBREDDIT_METADATA_QUEUE_EVENT_TYPE,
    SUBREDDIT_METADATA_SORT_KEY,
    SubredditMetadataRow,
    make_subreddit_metadata_partition_key,
)
from indexing.handlers.tasks.creator_stats import CreatorStatsForSubredditRow
from indexing.handlers.tasks.heatmap_builder import HeatmapDataRow
from indexing.handlers.tasks.ngram_builder import NGramsRow
from indexing.handlers.tasks.top_listings import (
    TitleInfo,
    TopListingsDataRow,
    TopListingsIndexRow,
)
from indexing.handlers.tasks.word_analysis import WordAnalysisRow
from shared.aws.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.aws.sqs import SqsAdapter
from shared.date import get_datetime_from_iso_string, get_iso_time_string, now
from shared.error import InvalidInputError
from shared.reddit import SUBREDDIT_NAME_REGEX, ContentPeriod
from shared.reddit.about import get_info_for_subreddit
from shared.reddit.client import RedditClient
from shared.reddit.error import SubredditException
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator_model import (
    SubredditAttributes,
    SubredditErrorCode,
    SubredditMetadata,
)

logger: Final = logging.getLogger(__name__)


T = TypeVar("T")


@dataclass(frozen=True)
class GroupedSubredditData:
    metadata: SubredditMetadata
    flair: list[UserVisibleLinkFlair]


class FailedSubredditAttributesResponse(TypedDict):
    status: Literal["failed"]
    reason: SubredditErrorCode


class PendingSubredditAttributesResponse(TypedDict):
    status: Literal["pending"]


class ReadySubredditAttributesResponse(TypedDict):
    status: Literal["ready"]
    attributes: SubredditAttributes | None


class UnavailableSubredditAttributesResponse(TypedDict):
    status: Literal["unavailable"]


SubredditAttributesResponse = (
    FailedSubredditAttributesResponse
    | PendingSubredditAttributesResponse
    | ReadySubredditAttributesResponse
    | UnavailableSubredditAttributesResponse
)


class SubredditMetadataHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
        reddit_client: RedditClient,
        *,
        allow_new_indexing: bool,
        get_indexing_period: Callable[[], timedelta],
        get_access_token: Callable[[], str | None],
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter
        self._reddit_client = reddit_client
        self._allow_new_indexing = allow_new_indexing
        self._get_indexing_period = get_indexing_period
        self._get_access_token = get_access_token

    def get_attributes_with_status(
        self, subreddit_name: str
    ) -> SubredditAttributesResponse:
        if not SUBREDDIT_NAME_REGEX.match(subreddit_name):
            return {"status": "failed", "reason": SubredditErrorCode.NO_EXIST}
        raw_metadata = self.get_raw_metadata(subreddit_name)
        if not raw_metadata or not raw_metadata["metadata"]:
            access_token = self._get_access_token()
            if self._allow_new_indexing and access_token:
                if not raw_subreddit.does_subreddit_exist(
                    self._reddit_client, access_token, subreddit_name
                ):
                    return {"status": "failed", "reason": SubredditErrorCode.NO_EXIST}
                return {"status": "pending"}
            else:
                return {"status": "unavailable"}
        if (error_code := raw_metadata["metadata"]["code"]) is not None:
            return {"status": "failed", "reason": error_code}
        return {"status": "ready", "attributes": raw_metadata["metadata"]["attributes"]}

    def get_normalized_subreddit_name(self, subreddit_name: str) -> str | None:
        # Get the cached name, if available
        metadata = self.get_metadata_and_flair(subreddit_name)
        if metadata and (sr_attributes := metadata.metadata.get("attributes")):
            return sr_attributes["display_name"]

        # Get the name directly from Reddit as a fallback
        try:
            data = get_info_for_subreddit(
                # TODO
                self._reddit_client,
                subreddit_name,
                "",
            )
        except SubredditException:
            return None
        except Exception:
            logger.exception("Failed to get fallback normalized subreddit name")
            return subreddit_name.lower()

        try:
            return data["display_name"]
        except KeyError:
            logger.exception(
                "display_name not found in subreddit information blob for r/%s",
                subreddit_name,
            )

        return subreddit_name.lower()

    def get_metadata_and_flair(self, subreddit_name: str):
        raw_record = self.get_raw_metadata(subreddit_name)
        if raw_record is None:
            return None
        if raw_record["flair"] is None or raw_record["metadata"] is None:
            return None
        return GroupedSubredditData(raw_record["metadata"], raw_record["flair"])

    def get_raw_metadata(self, subreddit_name: str):
        sanitized_subreddit = _sanitize_subreddit_query(subreddit_name)

        data_row = self._get_metadata_row(sanitized_subreddit)

        if self._should_index(sanitized_subreddit, data_row):
            self._request_indexing(sanitized_subreddit, first_index=data_row is None)

        if data_row is None:
            return None

        return data_row

    def batch_get_metadata(self, subreddit_names: list[str]):
        sanitized_names = {_sanitize_subreddit_query(name) for name in subreddit_names}
        results = self._table_adapter.batch_read_parallel(
            [
                {
                    "id": make_subreddit_metadata_partition_key(name),
                    "sort_key": SUBREDDIT_METADATA_SORT_KEY,
                }
                for name in sanitized_names
            ]
        )

        results = cast(list[SubredditMetadataRow | None], results)

        ret = {
            item["id"].split("_", 1)[-1]: item
            for item in results
            if (
                item is not None
                and item["index_version"] <= LATEST_SUBREDDIT_METADATA_ROW_VERSION
            )
        }

        self._request_batch_indexing(
            list(sanitized_names.difference(ret)), first_index=True
        )

        previously_indexed = list(frozenset(ret))
        self._request_batch_indexing(
            [item for item in previously_indexed if self._should_index(item, ret[item])]
        )

        return {
            name: GroupedSubredditData(rules["metadata"], rules["flair"])
            for name, rules in ret.items()
            if rules
            if rules["metadata"] and rules["flair"]
        }

    def _should_index(
        self,
        query: str,
        data_row: SubredditMetadataRow | None,
    ):
        if query.startswith("u_"):
            return False

        if not data_row:
            return self._allow_new_indexing

        if last_attempt := data_row["last_attempt"]:
            last_attempt_dt = get_datetime_from_iso_string(last_attempt)
            if now() < (last_attempt_dt + timedelta(minutes=30)):
                return False

        # If a subreddit is banned, assume it's never coming back
        metadata = data_row["metadata"]
        if metadata is not None and metadata["code"] == SubredditErrorCode.BANNED:
            return False

        # Re-index private subreddits more quickly (for things like protests)
        if metadata is not None and metadata["code"] == SubredditErrorCode.PRIVATE:
            return True

        last_updated = data_row["last_updated"]
        if last_updated is not None:
            last_updated_dt = get_datetime_from_iso_string(last_updated)
            if now() < (last_updated_dt + self._get_indexing_period()):
                return False

        return True

    def _get_metadata_row(self, query: str):
        result = self._table_adapter.read(
            {"name": "id", "value": make_subreddit_metadata_partition_key(query)},
            {"name": "sort_key", "value": SUBREDDIT_METADATA_SORT_KEY},
        )
        result = cast(SubredditMetadataRow | None, result)
        if (
            result is not None
            and result["index_version"] > LATEST_SUBREDDIT_METADATA_ROW_VERSION
        ):
            return None
        return result

    def _request_indexing(self, query: str, *, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": SUBREDDIT_METADATA_QUEUE_EVENT_TYPE,
                "name": query,
                "first_index": first_index,
            },
        )

    def _request_batch_indexing(
        self, requests: list[str], *, first_index: bool = False
    ):
        logger.warning(
            "Requesting indexing for a batch (first time - %s): %s",
            first_index,
            requests,
        )
        self._queue_adapter.batch_enqueue(
            [
                {
                    "message": {
                        "type": SUBREDDIT_METADATA_QUEUE_EVENT_TYPE,
                        "name": subreddit_name,
                        "first_index": first_index,
                    },
                }
                for subreddit_name in requests
            ]
        )


# TODO: This is repeated elsewhere
_PUNCTUATION: Final = r"""!"#$%&()*+,./:;<=>?@[\]^`{|}~- """


def _sanitize_subreddit_query(query: str):
    ascii_only = query.encode("ascii", "ignore").decode("ascii").lower()
    return ascii_only.translate(str.maketrans("", "", _PUNCTUATION))[:20]


class _PendingResponse(TypedDict):
    status: ReadOnly[Literal["pending"]]


class _FailureResponse(TypedDict):
    status: ReadOnly[Literal["failed"]]
    reason: ReadOnly[SubredditErrorCode]


class _UnavailableResponse(TypedDict):
    status: ReadOnly[Literal["unavailable"]]


class _ReadyGetAllDataResponse(TypedDict):
    status: ReadOnly[Literal["ready"]]
    time: ReadOnly[dict[str, Any]]
    creator: ReadOnly[dict[str, Any]]
    title: ReadOnly[dict[str, Any]]


AllSubredditDataResponse = (
    _ReadyGetAllDataResponse
    | _PendingResponse
    | _FailureResponse
    | _UnavailableResponse
)


class _ReadyGetBestTimeForDateAndSubredditResponse(TypedDict):
    status: ReadOnly[Literal["ready"]]
    date: ReadOnly[str]


_GetBestTimeForDateAndSubredditResponse = (
    _ReadyGetBestTimeForDateAndSubredditResponse
    | _PendingResponse
    | _FailureResponse
    | _UnavailableResponse
)


class _ReadyBestDateTimeForSubredditResponse(TypedDict):
    status: Literal["ready"]
    times: list[list[BestTimeCondensed]]


AllBestDateTimeForSubredditResponse = (
    _ReadyBestDateTimeForSubredditResponse
    | _PendingResponse
    | _FailureResponse
    | _UnavailableResponse
)


class ReadyPaginatedPostsResponse(TypedDict):
    status: Literal["ready"]
    data: list[TitleInfo]
    next: NotRequired[int]


PaginatedPostsResponse = (
    ReadyPaginatedPostsResponse
    | _PendingResponse
    | _FailureResponse
    | _UnavailableResponse
)


class SubredditPostsHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
        reddit_client: RedditClient,
        get_access_token: Callable[[], str | None],
        *,
        get_indexing_periods: Callable[[], dict[ContentPeriod, timedelta]],
        allow_new_indexing: bool,
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter
        self._allow_new_indexing = allow_new_indexing
        self._get_indexing_periods = get_indexing_periods
        self._reddit_client = reddit_client
        self._get_access_token = get_access_token

    def get_all_data(
        self, subreddit_name: str, period: ContentPeriod
    ) -> AllSubredditDataResponse:
        (
            aggregate_status_row,
            time_row,
            creator_stats_row,
            title_analysis_stats_row,
            top_listings_stats_row,
            title_ngrams_row,
        ) = self._get_all_data_rows(subreddit_name.lower(), period)

        if incomplete_status := self._index_if_necessary(
            subreddit_name, period, aggregate_status_row
        ):
            return incomplete_status

        if (
            time_row is None
            or creator_stats_row is None
            or title_analysis_stats_row is None
            or top_listings_stats_row is None
            or title_ngrams_row is None
        ):
            return {"status": "pending"}

        return {
            "status": "ready",
            "time": {
                "data": time_row["heatmap_data"],
                "best": get_ten_best_time_offsets(
                    time_row["heatmap_data"], time_row["best_time_per_hour_data"]
                ),
            },
            "creator": {
                "highest_scoring": creator_stats_row["top_twenty_creators_by_score"],
                "most_consistent": creator_stats_row[
                    "top_twenty_creators_by_consistency"
                ],
            },
            "title": {
                # "top": top_listings_stats_row["top_titles"],
                "words": title_analysis_stats_row["top_words"],
                "total": title_analysis_stats_row["seen"],
                "phrases": {
                    "2": title_ngrams_row["two_grams"],
                    "3": title_ngrams_row["three_grams"],
                    "4": title_ngrams_row["four_grams"],
                    "5": title_ngrams_row["five_grams"],
                    "6": title_ngrams_row["six_grams"],
                },
            },
        }

    def get_paginated_posts(
        self,
        *,
        subreddit_name: str,
        period: ContentPeriod,
        page_size: int,
        page_number: int,
        media_only: bool = False,
    ) -> PaginatedPostsResponse:
        if page_size < 1:
            error_message = "Bad page size"
            raise ValueError(error_message)

        if page_number < 0:
            error_message = "Bad page number"
            raise ValueError(error_message)

        normalized_subreddit_name = subreddit_name.lower()
        aggregate_status_row, top_posts_index_row = self._get_top_listings_index_row(
            normalized_subreddit_name, period
        )

        if incomplete_status := self._index_if_necessary(
            normalized_subreddit_name, period, aggregate_status_row
        ):
            return incomplete_status

        if top_posts_index_row is None:
            return {"status": "pending"}

        row_count = top_posts_index_row[
            "media_row_count" if media_only else "row_count"
        ]

        if row_count > 0:
            start_index = page_number * page_size

            if start_index >= row_count:
                error_message = "Out of range"
                raise ValueError(error_message)

            end_index = min(row_count, start_index + page_size) - 1

            args = QueryArgsBuilder(
                partition_key={
                    "name": "id",
                    "value": make_subreddit_partition_key(
                        normalized_subreddit_name, period
                    ),
                },
                index_name="Secondary" if media_only else None,
            ).between(
                "sk2" if media_only else "sort_key",
                f"top-listings_{'m' if media_only else ''}{start_index:04}",
                f"top-listings_{'m' if media_only else ''}{end_index:04}",
            )
            query_result = self._table_adapter.query(args)
            items = cast(list[TopListingsDataRow], query_result["Items"])
            if end_index + 1 < row_count:
                next_index = end_index + 1
            else:
                next_index = None
        else:
            items = []
            next_index = None

        ret: ReadyPaginatedPostsResponse = {
            "status": "ready",
            "data": [item["data"] for item in items],
        }

        if next_index:
            ret["next"] = int(next_index)

        return ret

    def get_all_best_time_data(
        self, subreddit_name: str, period: ContentPeriod, timezone: str
    ) -> AllBestDateTimeForSubredditResponse:
        aggregate_status_row, time_row = self._get_public_data_rows(
            subreddit_name.lower(), period
        )

        if incomplete_status := self._index_if_necessary(
            subreddit_name, period, aggregate_status_row
        ):
            return incomplete_status

        if time_row is None:
            return {"status": "pending"}

        return {
            "status": "ready",
            "times": get_n_best_times_for_each_weekday(
                time_row["heatmap_data"],
                time_row["best_time_per_hour_data"],
                5,
                timezone,
            ),
        }

    def get_best_time_for_date_and_subreddit(
        self, subreddit_name: str, iso_date: str, timezone: str
    ) -> _GetBestTimeForDateAndSubredditResponse:
        aggregate_status_row, time_row = self._get_public_data_rows(
            subreddit_name.lower(), ContentPeriod.YEAR
        )

        if incomplete_status := self._index_if_necessary(
            subreddit_name, ContentPeriod.YEAR, aggregate_status_row
        ):
            return incomplete_status

        if time_row is None:
            return {"status": "pending"}

        data = get_best_time_for_each_weekday(
            time_row["heatmap_data"],
            time_row["best_time_per_hour_data"],
            timezone,
        )

        return {"status": "ready", "date": _replace_with_best_time(iso_date, data)}

    def force_request_indexing(self, subreddit_name: str, period: ContentPeriod):
        aggregate_status_row = self._get_aggregate_status_row(subreddit_name, period)
        result = self._index_if_necessary(
            subreddit_name.lower(), period, aggregate_status_row
        )
        if result is None:
            return "ready"
        return result["status"]

    def _index_if_necessary(
        self,
        subreddit_name: str,
        period: ContentPeriod,
        aggregate_status_row: SubredditAggregateStatusRow | None,
    ) -> _FailureResponse | _PendingResponse | _UnavailableResponse | None:
        access_token = self._get_access_token()

        if not aggregate_status_row:
            if not SUBREDDIT_NAME_REGEX.match(subreddit_name):
                return {"status": "failed", "reason": SubredditErrorCode.NO_EXIST}
            if not access_token or not self._allow_new_indexing:
                return {"status": "unavailable"}
            try:
                if not raw_subreddit.does_subreddit_exist(
                    self._reddit_client, access_token, subreddit_name
                ):
                    return {"status": "failed", "reason": SubredditErrorCode.NO_EXIST}
            except StopIndexing:
                return {"status": "failed", "reason": SubredditErrorCode.REDDIT_ERROR}
            if subreddit_name.startswith("u_"):
                return {"status": "failed", "reason": SubredditErrorCode.USER}
            logger.info(
                "Subreddit-level indexing was requested for r/%s because the aggregate status row was not found",
                subreddit_name,
            )
            self._request_indexing(subreddit_name, period, first_index=True)
            return {"status": "pending"}

        if not access_token or not self._allow_new_indexing:
            return None

        indexing_allowed_by_time = True
        if last_attempt := aggregate_status_row["last_attempt"]:
            last_attempt_dt = get_datetime_from_iso_string(last_attempt)
            if now() < (last_attempt_dt + timedelta(minutes=30)):
                indexing_allowed_by_time = False
                if aggregate_status_row["last_updated"] is None:
                    return {"status": "pending"}

        # If a subreddit is banned, assume it's never coming back
        if aggregate_status_row["banned"]:
            return {"status": "failed", "reason": SubredditErrorCode.BANNED}

        if indexing_allowed_by_time:
            if aggregate_status_row["last_updated"] is None:
                logger.info(
                    "Subreddit-level indexing was requested for r/%s because no last_updated date was present",
                    subreddit_name,
                )
                self._request_indexing(subreddit_name, period)
            elif aggregate_status_row["private"]:
                # Re-index private subreddits more quickly (for things like protests)
                logger.info(
                    "Subreddit-level indexing was requested for r/%s because was formerly private",
                    subreddit_name,
                )
                self._request_indexing(subreddit_name, period)
            else:
                last_updated = get_datetime_from_iso_string(
                    aggregate_status_row["last_updated"]
                )
                stale_data_interval = self._get_indexing_periods()[period]
                current_date = now()
                if current_date > (last_updated + stale_data_interval):
                    logger.info(
                        "Subreddit-level indexing was requested for r/%s because the data is stale (current_date: %s > last_updated: %s + stale_data_interval: %s)",
                        subreddit_name,
                        current_date,
                        last_updated,
                        stale_data_interval,
                    )
                    self._request_indexing(subreddit_name, period)

        if aggregate_status_row["private"]:
            return {"status": "failed", "reason": SubredditErrorCode.PRIVATE}
        if aggregate_status_row["quarantined"]:
            return {"status": "failed", "reason": SubredditErrorCode.QUARANTINED}
        if aggregate_status_row["other_error"]:
            return {"status": "failed", "reason": SubredditErrorCode.OTHER}
        return None

    def _get_all_data_rows(self, subreddit_name: str, period: ContentPeriod):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": AGGREGATE_STATUS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": BEST_TIMES_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": CREATOR_STATS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": TITLE_ANALYSIS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": TOP_LISTINGS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": TITLE_NGRAMS_SORT_KEY,
                },
            ]
        )

        aggregate_status_row = _find(
            results, AGGREGATE_STATUS_SORT_KEY, SubredditAggregateStatusRow
        )
        raw_time_row = _find(results, BEST_TIMES_SORT_KEY, HeatmapDataRow)
        raw_creator_stats_row = _find(
            results, CREATOR_STATS_SORT_KEY, CreatorStatsForSubredditRow
        )
        title_analysis_stats_row = _find(
            results, TITLE_ANALYSIS_SORT_KEY, WordAnalysisRow
        )
        top_listings_stats_row = _find(
            results, TOP_LISTINGS_SORT_KEY, TopListingsIndexRow
        )
        title_ngrams_row = _find(results, TITLE_NGRAMS_SORT_KEY, NGramsRow)

        return (
            aggregate_status_row,
            raw_time_row,
            raw_creator_stats_row,
            title_analysis_stats_row,
            top_listings_stats_row,
            title_ngrams_row,
        )

    def _get_top_listings_index_row(self, subreddit_name: str, period: ContentPeriod):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": AGGREGATE_STATUS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": TOP_LISTINGS_SORT_KEY,
                },
            ]
        )
        aggregate_status_row = _find(
            results, AGGREGATE_STATUS_SORT_KEY, SubredditAggregateStatusRow
        )
        top_listings_index_row = _find(
            results, TOP_LISTINGS_SORT_KEY, TopListingsIndexRow
        )
        return aggregate_status_row, top_listings_index_row

    def _get_public_data_rows(self, subreddit_name: str, period: ContentPeriod):
        results = self._table_adapter.batch_read(
            [
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": AGGREGATE_STATUS_SORT_KEY,
                },
                {
                    "id": make_subreddit_partition_key(subreddit_name, period),
                    "sort_key": BEST_TIMES_SORT_KEY,
                },
            ]
        )
        aggregate_status_row = _find(
            results, AGGREGATE_STATUS_SORT_KEY, SubredditAggregateStatusRow
        )
        raw_time_row = _find(results, BEST_TIMES_SORT_KEY, HeatmapDataRow)

        return aggregate_status_row, raw_time_row

    def _get_aggregate_status_row(self, subreddit_name: str, period: ContentPeriod):
        row = self._table_adapter.read(
            {
                "name": "id",
                "value": make_subreddit_partition_key(subreddit_name, period),
            },
            {"name": "sort_key", "value": AGGREGATE_STATUS_SORT_KEY},
        )
        return cast(SubredditAggregateStatusRow | None, row)

    def _request_indexing(
        self, subreddit_name: str, period: ContentPeriod, *, first_index: bool = False
    ):
        self._queue_adapter.enqueue(
            {
                "type": SUBREDDIT_QUEUE_EVENT_TYPE,
                "name": subreddit_name,
                "period": period,
                "first_index": first_index,
                # TODO: Include the requestor in indexing requests for greater auditability, ability to rate-limit users
                "requestor": "",
            },
        )


def _find(rows: Any, sort_key: str, type_: type[T]) -> T | None:
    for row in rows:
        if row["sort_key"] == sort_key:
            return cast(type_, row)
    return None


def _replace_with_best_time(
    iso_date: str, best_times_per_weekday: list[BestTimeCondensed]
):
    try:
        dt = get_datetime_from_iso_string(iso_date)
    except Exception:
        error_message = "Bad date format"
        raise InvalidInputError(error_message)
    best_time = best_times_per_weekday[dt.weekday()]
    dt = dt.replace(
        hour=int(best_time["h"]), minute=int(best_time["m"]), second=0, microsecond=0
    )
    return get_iso_time_string(dt)
