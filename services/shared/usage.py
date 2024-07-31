from datetime import datetime
from decimal import Decimal
from typing import Any, Literal, NotRequired, TypedDict, cast

from dateutil.relativedelta import relativedelta

from shared.alerts import send_alert
from shared.date import get_datetime_from_iso_string, get_iso_time_string
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder
from shared.principal import SimplePrincipal
<<<<<<< Updated upstream
from shared.scheduling.scheduler import PostScheduler
=======
from shared.scheduler import PostScheduler
from shared.util import get_datetime_from_iso_string, get_iso_time_string
>>>>>>> Stashed changes

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "usage_type"
_SOCIAL_ACCOUNTS_COLUMN_NAME = "accounts"
_FILES_SORT_KEY_VALUE = "files"
_FILES_COUNT_COLUMN_NAME = "count"
_FILES_SIZE_COLUMN_NAME = "size"
_TEAM_MEMBER_COUNT_COLUMN_NAME = "members"
_TEAM_SORT_KEY_VALUE = "team"
_SCHEDULED_POST_COUNT_COLUMN_NAME = "scheduled_post_count"
_COMPLETED_POST_COUNT_COLUMN_NAME = "completed_post_count"
_IMPORT_SESSION_COLUMN_NAME = "open_sessions"
_IMPORT_SESSION_SORT_KEY_VALUE = "import_post_session"
_ACTIVE_CONNECTIONS_COLUMN_NAME = "active_connections"
_START_DATE_SORT_KEY_VALUE = "start_date"
_AGGREGATABLE_ACCOUNT_TYPES = frozenset(["reddit", "tiktok"])


class _FileQuotaInfo(TypedDict):
    size: int
    count: int


class _EntityResourceTrackingStartDate(TypedDict):
    id: str  # entity_id
    usage_type: Literal["start_date"]
    date: str


class _TimeRestrictedResourceRow(TypedDict):
    id: str  # entity_id
    usage_type: str  # period_{offset_from_entity_start_date}
    scheduled_post_count: int | Decimal
    completed_post_count: NotRequired[int | Decimal]


class _PostPeriodInfo(TypedDict):
    offset: int
    start_date: str
    end_date: str


class UsagePeriodBoundaries(TypedDict):
    start_date: str
    end_date: str


class UsageManager:
    def __init__(self, usage_table_adapter: DynamoAdapter):
        self._data_handle = usage_table_adapter

    def get_post_count_with_period(
        self,
        entity_id: str,
        date_to_query: datetime,
        post_status: Literal["scheduled", "completed"],
    ) -> tuple[int, UsagePeriodBoundaries]:
        period_data = _get_usage_period_dates_and_offset(
            self.get_entity_start_date(entity_id), date_to_query
        )
        return self._get_post_count_for_period(
            entity_id, period_data["offset"], post_status
        ), {
            "start_date": period_data["start_date"],
            "end_date": period_data["end_date"],
        }

    def get_post_count_for_period(
        self,
        entity_id: str,
        date_to_query: datetime,
        post_status: Literal["scheduled", "completed"],
    ):
        return self.get_post_count_with_period(entity_id, date_to_query, post_status)[0]

    def _get_post_count_for_period(
        self,
        entity_id: str,
        period_offset: int,
        post_type: Literal["scheduled", "completed"],
    ):
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": f"period_{period_offset}"},
        )
        row = cast(_TimeRestrictedResourceRow | None, row)
        if not row:
            return 0
        return int(
            row[_SCHEDULED_POST_COUNT_COLUMN_NAME]
            if post_type == "scheduled"
            else row.get(_COMPLETED_POST_COUNT_COLUMN_NAME, 0)
        )

    def get_entity_start_date(self, entity_id: str):
        raw_record = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _START_DATE_SORT_KEY_VALUE},
        )
        record = cast(_EntityResourceTrackingStartDate | None, raw_record)

        if not record:
            return self.update_entity_start_date(entity_id, get_iso_time_string())

        return get_datetime_from_iso_string(record["date"])

    def update_entity_start_date(self, entity_id: str, date: str):
        record: _EntityResourceTrackingStartDate | None = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: "start_date",
            "date": date,
        }
        self._data_handle.write(record)
        return get_datetime_from_iso_string(date)

    def add_scheduled_post(self, entity_id: str, scheduled_date: str):
        entity_start_date = self.get_entity_start_date(entity_id)
        self._add_scheduled_post(entity_id, scheduled_date, entity_start_date)

    def _add_scheduled_post(
        self, entity_id: str, scheduled_date: str, entity_start_date: datetime
    ):
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {
                "name": _SORT_KEY_NAME,
                "value": f"period_{_determine_usage_period_as_offset(entity_start_date, get_datetime_from_iso_string(scheduled_date))}",
            },
            _SCHEDULED_POST_COUNT_COLUMN_NAME,
        )

    def delete_scheduled_post(self, entity_id: str, scheduled_date: str):
        entity_start_date = self.get_entity_start_date(entity_id)
        self._delete_scheduled_post(entity_id, scheduled_date, entity_start_date)

    def _delete_scheduled_post(
        self, entity_id: str, scheduled_date: str, entity_start_date: datetime
    ):
        self._data_handle.decrement(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {
                "name": _SORT_KEY_NAME,
                "value": f"period_{_determine_usage_period_as_offset(entity_start_date, get_datetime_from_iso_string(scheduled_date))}",
            },
            _SCHEDULED_POST_COUNT_COLUMN_NAME,
        )

    def update_scheduled_post(
        self, entity_id: str, old_scheduled_date: str, new_scheduled_date: str
    ):
        entity_start_date = self.get_entity_start_date(entity_id)
        if not _is_same_period(
            entity_start_date, old_scheduled_date, new_scheduled_date
        ):
            self._add_scheduled_post(entity_id, new_scheduled_date, entity_start_date)
            self._delete_scheduled_post(
                entity_id, old_scheduled_date, entity_start_date
            )

    def record_post(self, entity_id: str, scheduled_date: str):
        entity_start_date = self.get_entity_start_date(entity_id)
        period_offset = _determine_usage_period_as_offset(
            entity_start_date, get_datetime_from_iso_string(scheduled_date)
        )
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": f"period_{period_offset}"},
            _COMPLETED_POST_COUNT_COLUMN_NAME,
        )

    def add_social_account(self, entity_id: str, service_name: str, username: str):
        username_key: DynamoKey = {
            "name": _PARTITION_KEY_NAME,
            "value": f"{service_name.lower()}_{username.lower()}",
        }
        global_sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": "global",
        }
        self._data_handle.increment(
            username_key,
            global_sort_key,
            _ACTIVE_CONNECTIONS_COLUMN_NAME,
        )

        values_to_increment = [service_name]
        if service_name in _AGGREGATABLE_ACCOUNT_TYPES:
            values_to_increment.append("all")
        self._data_handle.increment_many(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": "accounts"},
            values_to_increment,
        )

        global_usage_row = self._data_handle.read(username_key, global_sort_key)
        if global_usage_row:
            connection_count = cast(
                Decimal, global_usage_row.get(_ACTIVE_CONNECTIONS_COLUMN_NAME, 0)
            )
            if connection_count > 2:
                send_alert(
                    f"{service_name.capitalize()} account {username} is linked to {connection_count} PostDaddy accounts (latest is {entity_id})."
                )

    def delete_social_account(self, entity_id: str, service_name: str, username: str):
        values_to_decrement = [service_name]
        if service_name in _AGGREGATABLE_ACCOUNT_TYPES:
            values_to_decrement.append("all")
        self._data_handle.decrement_many(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": "accounts"},
            values_to_decrement,
        )
        self._data_handle.decrement(
            {
                "name": _PARTITION_KEY_NAME,
                "value": f"{service_name.lower()}_{username.lower()}",
            },
            {"name": _SORT_KEY_NAME, "value": "global"},
            _ACTIVE_CONNECTIONS_COLUMN_NAME,
        )

    def get_social_account_count(self, entity_id: str, service_name: str):
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": "accounts"},
        )
        if not row:
            return 0
        return cast(int, row.get(service_name, 0))

    def add_team_member(self, principal_id: str):
        _assert_team(principal_id)
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _TEAM_SORT_KEY_VALUE},
            _TEAM_MEMBER_COUNT_COLUMN_NAME,
        )

    def delete_team_member(self, principal_id: str):
        _assert_team(principal_id)
        self._data_handle.decrement(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _TEAM_SORT_KEY_VALUE},
            _TEAM_MEMBER_COUNT_COLUMN_NAME,
        )

    def get_team_member_count(self, principal_id: str):
        _assert_team(principal_id)
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _TEAM_SORT_KEY_VALUE},
        )
        if not row:
            return 0
        return cast(int, row[_TEAM_MEMBER_COUNT_COLUMN_NAME])

    def get_file_quota_info(self, principal_id: str) -> _FileQuotaInfo:
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _FILES_SORT_KEY_VALUE},
        )
        if not row:
            return {"size": 0, "count": 0}

        return {
            "size": cast(int, row[_FILES_SIZE_COLUMN_NAME]),
            "count": cast(int, row[_FILES_COUNT_COLUMN_NAME]),
        }

    def add_file(self, principal_id: str, size: int):
        entity_id, _context_id = principal_id.split("_", maxsplit=1)
        self._increment_file_counters(principal_id, size)
        self._increment_file_counters(entity_id, size)

    def _increment_file_counters(self, id_: str, file_size: int):
        self._update_file_counters(id_, 1, file_size)

    def _update_file_counters(self, id_: str, file_count: int, total_file_size: int):
        self._data_handle.update_ints_by_delta(
            {"name": _PARTITION_KEY_NAME, "value": id_},
            {"name": _SORT_KEY_NAME, "value": _FILES_SORT_KEY_VALUE},
            {
                _FILES_SIZE_COLUMN_NAME: total_file_size,
                _FILES_COUNT_COLUMN_NAME: file_count,
            },
        )

    def delete_file(self, principal_id: str, size: int):
        entity_id, _context_id = principal_id.split("_", maxsplit=1)
        self._decrement_file_counters(principal_id, size)
        self._decrement_file_counters(entity_id, size)

    def _decrement_file_counters(self, id_: str, file_size: int):
        self._update_file_counters(id_, -1, -file_size)

    def add_import_session(self, principal_id: str):
        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": principal_id}
        sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": _IMPORT_SESSION_SORT_KEY_VALUE,
        }
        self._data_handle.increment(
            partition_key, sort_key, _IMPORT_SESSION_COLUMN_NAME
        )

    def delete_import_session(self, principal_id: str):
        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": principal_id}
        sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": _IMPORT_SESSION_SORT_KEY_VALUE,
        }
        self._data_handle.decrement(
            partition_key, sort_key, _IMPORT_SESSION_COLUMN_NAME
        )

    def get_open_reddit_import_session_count(self, principal_id: str):
        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": principal_id}
        sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": _IMPORT_SESSION_SORT_KEY_VALUE,
        }
        data = self._data_handle.read(partition_key, sort_key)

        if not data:
            return 0

        return cast(int, data.get(_IMPORT_SESSION_COLUMN_NAME, 0))


def _get_usage_period_dates_and_offset(
    entity_start_date: datetime, post_date: datetime
) -> _PostPeriodInfo:
    offset = _determine_usage_period_as_offset(entity_start_date, post_date)
    begin_date = entity_start_date + relativedelta(months=offset)
    end_date = entity_start_date + relativedelta(months=offset + 1)
    return {
        "offset": offset,
        "start_date": get_iso_time_string(begin_date),
        "end_date": get_iso_time_string(end_date),
    }


def _determine_usage_period_as_offset(entity_start_date: datetime, post_date: datetime):
    # Calculate the month difference between post_date and subscription_start_date
    month_diff = (
        (post_date.year - entity_start_date.year) * 12
        + post_date.month
        - entity_start_date.month
    )

    # Adjust for cases when the post is on the same day as the subscription_start but before the subscription time
    # Also adjust for cases when the post is in the same month as the subscription_start but before the subscription day
    if (
        post_date.day == entity_start_date.day
        and post_date.time() < entity_start_date.time()
    ) or post_date.day < entity_start_date.day:
        month_diff -= 1

    return month_diff


def _is_same_period(entity_start_date: datetime, first_date: str, second_date: str):
    old_period_offset = _determine_usage_period_as_offset(
        entity_start_date, get_datetime_from_iso_string(first_date)
    )
    new_period_offset = _determine_usage_period_as_offset(
        entity_start_date, get_datetime_from_iso_string(second_date)
    )

    return old_period_offset == new_period_offset


def _assert_team(principal_id: str):
    if "_t" not in principal_id:
        error_message = (
            f"Calling a team usage tracking operation on non-team {principal_id}"
        )
        raise AssertionError(error_message)


class UsageReaggregator:
    def __init__(self, usage_table_adapter: DynamoAdapter, scheduler: PostScheduler):
        self._usage_table_adapter = usage_table_adapter
        self._scheduler = scheduler

    def reaggregate_scheduled_post_counts(
        self, entity_id: str, new_iso_start_date: str
    ):
        new_start_date = get_datetime_from_iso_string(new_iso_start_date)

        self._clear_existing_usage_aggregations(entity_id)
        aggregations = self._build_reaggregations(entity_id, new_start_date)
        self._write_new_usage_rows(entity_id, aggregations)

    def _clear_existing_usage_aggregations(self, entity_id: str):
        self._usage_table_adapter.query_batch_delete(
            QueryArgsBuilder(
                {"name": _PARTITION_KEY_NAME, "value": entity_id}
            ).begins_with(_SORT_KEY_NAME, "period_"),
            _SORT_KEY_NAME,
        )

    def _build_reaggregations(self, entity_id: str, new_start_date: datetime):
        scheduled_post_dates = self._scheduler.get_dates_for_scheduled_posts(
            SimplePrincipal(entity_id, "all")
        )
        new_aggregations: dict[int, int] = {}

        for iso_scheduled_date in scheduled_post_dates:
            scheduled_date = get_datetime_from_iso_string(iso_scheduled_date)

            if scheduled_date < new_start_date:
                continue

            period = _determine_usage_period_as_offset(new_start_date, scheduled_date)
            try:
                new_aggregations[period] += 1
            except KeyError:
                new_aggregations[period] = 1

        return new_aggregations

    def _write_new_usage_rows(self, entity_id: str, periods_and_counts: dict[int, int]):
        self._usage_table_adapter.batch_write(
            [
                {
                    _PARTITION_KEY_NAME: entity_id,
                    _SORT_KEY_NAME: f"period_{period_number}",
                    _SCHEDULED_POST_COUNT_COLUMN_NAME: count,
                }
                for period_number, count in periods_and_counts.items()
            ]
        )


class UsageLimitTracker:
    def __init__(
        self, usage_manager: UsageManager, entity_id: str, entity_post_limit: int
    ):
        self._usage_manager = usage_manager
        self._entity_id = entity_id
        self._entity_post_limit = entity_post_limit
        self._entity_start_date = self._usage_manager.get_entity_start_date(entity_id)
        self._windows: dict[int, int] = {}

    def validate_can_schedule_post(self, scheduled_date: str):
        # TODO: Could be an optimization here where you get the upper and lower limit dates and query_all in between
        # to prevent all of the individual database reads
        scheduled_datetime = get_datetime_from_iso_string(scheduled_date)
        window_offset = _determine_usage_period_as_offset(
            self._entity_start_date, scheduled_datetime
        )
        if window_offset not in self._windows:
            self._windows[
                window_offset
            ] = self._usage_manager.get_post_count_for_period(
                self._entity_id, scheduled_datetime, "scheduled"
            )
        if self._windows[window_offset] >= self._entity_post_limit:
            error_data = _get_usage_period_dates_and_offset(
                self._entity_start_date, scheduled_datetime
            )
<<<<<<< Updated upstream
            raise LimitExceededError(
                error_data["start_date"],
                error_data["end_date"],
                self._entity_post_limit,
            )
        return window_offset

    def validate_can_edit_post(self, old_scheduled_date: str, new_scheduled_date: str):
        old_datetime = get_datetime_from_iso_string(old_scheduled_date)
        new_datetime = get_datetime_from_iso_string(new_scheduled_date)
        old_period = _determine_usage_period_as_offset(
            self._entity_start_date, old_datetime
        )
        new_period = _determine_usage_period_as_offset(
            self._entity_start_date, new_datetime
        )
        if old_period == new_period:
            return None
        return self.validate_can_schedule_post(new_scheduled_date)

    def push_post(self, scheduled_date: str):
        # TODO: Could be an optimization here where you get the upper and lower limit dates and query_all in between
        # to prevent all of the individual database reads
        window_offset = self.validate_can_schedule_post(scheduled_date)
=======
            raise LimitExceededError(error_data["start_date"], error_data["end_date"])
>>>>>>> Stashed changes
        self._windows[window_offset] += 1


class LimitExceededError(Exception):
<<<<<<< Updated upstream
    def __init__(
        self,
        period_start: str,
        period_end: str,
        post_limit: int,
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(*args, **kwargs)
        self._period_start = period_start
        self._period_end = period_end
        self._post_limit = post_limit
=======
    def __init__(self, period_start: str, period_end: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self._period_start = period_start
        self._period_end = period_end
>>>>>>> Stashed changes

    @property
    def period_start(self):
        return self._period_start

    @property
    def period_end(self):
        return self._period_end
<<<<<<< Updated upstream

    @property
    def post_limit(self):
        return self._post_limit
=======
>>>>>>> Stashed changes
