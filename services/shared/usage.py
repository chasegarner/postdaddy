from datetime import datetime
from decimal import Decimal
from typing import Literal, TypedDict, cast

from shared.alerts import send_alert
from shared.dynamo import DynamoAdapter, DynamoKey
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "usage_type"
_SOCIAL_ACCOUNTS_COLUMN_NAME = "accounts"
_FILES_SORT_KEY_VALUE = "files"
_FILES_COUNT_COLUMN_NAME = "count"
_FILES_SIZE_COLUMN_NAME = "size"
_TEAM_MEMBER_COUNT_COLUMN_NAME = "members"
_TEAM_SORT_KEY_VALUE = "team"
_POST_COUNT_COLUMN_NAME = "scheduled_post_count"
_COMPLETED_POST_COUNT_COLUMN_NAME = "completed_post_count"
_IMPORT_SESSION_COLUMN_NAME = "open_sessions"
_IMPORT_SESSION_SORT_KEY_VALUE = "import_post_session"
_ACTIVE_CONNECTIONS_COLUMN_NAME = "active_connections"
_START_DATE_SORT_KEY_VALUE = "start_date"


class _FileQuotaInfo(TypedDict):
    size: int
    count: int


class _EntityResourceTrackingStartDate(TypedDict):
    id: str  # entity_id
    usage_type: Literal["start_date"]
    date: str


class UsageManager:
    def __init__(self, usage_table_adapter: DynamoAdapter):
        self._data_handle = usage_table_adapter

    def get_cumulative_monthly_scheduled_posts(
        self, entity_id: str, date_to_query: datetime
    ):
        # TODO: Update to use periods rather than month boundaries
        date = _reduce_datetime_to_month_granularity(date_to_query)
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": date},
        )
        if not row:
            return 0
        return cast(int, row[_POST_COUNT_COLUMN_NAME])

    def get_cumulative_current_month_scheduled_posts(self, entity_id: str):
        return self.get_cumulative_monthly_scheduled_posts(entity_id, now())

    def get_cumulative_monthly_completed_posts(
        self, entity_id: str, date_to_query: datetime
    ):
        # TODO: Update to use periods rather than month boundaries
        date = _reduce_datetime_to_month_granularity(date_to_query)
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": date},
        )
        if not row:
            return 0

        try:
            return cast(int, row[_COMPLETED_POST_COUNT_COLUMN_NAME])
        except KeyError:
            return 0

    def _get_entity_start_date(self, entity_id: str):
        raw_record = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _START_DATE_SORT_KEY_VALUE},
        )
        record = cast(_EntityResourceTrackingStartDate | None, raw_record)

        if not record:
            record: _EntityResourceTrackingStartDate | None = {
                _PARTITION_KEY_NAME: entity_id,
                _SORT_KEY_NAME: "start_date",
                "date": get_iso_time_string(),
            }
            self._data_handle.write(record)

        return record["date"]

    def update_entity_start_date(self, entity_id: str, date: str):
        pass

    def add_scheduled_post(self, entity_id: str, scheduled_date: str):
        # TODO: Update to use periods rather than month boundaries
        month_timestamp = _reduce_timestamp_to_month_granularity(scheduled_date)
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": month_timestamp},
            _POST_COUNT_COLUMN_NAME,
        )

    def delete_scheduled_post(self, entity_id: str, scheduled_date: str):
        # TODO: Update to use periods rather than month boundaries
        month_timestamp = _reduce_timestamp_to_month_granularity(scheduled_date)
        self._data_handle.decrement(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": month_timestamp},
            _POST_COUNT_COLUMN_NAME,
            0,
        )

    def update_scheduled_post(
        self, entity_id: str, old_scheduled_date: str, new_scheduled_date: str
    ):
        if not _is_same_month(old_scheduled_date, new_scheduled_date):
            self.add_scheduled_post(entity_id, new_scheduled_date)
            self.delete_scheduled_post(entity_id, old_scheduled_date)

    # TODO: Could use posted_date rather than scheduled_date here but with caveats
    def record_post(self, entity_id: str, scheduled_date: str):
        # TODO: Update to use periods rather than month boundaries
        # TODO: I don't remember the point of tracking this statistic if I'm not going
        # to decrement the scheduled post count when I update this one.
        month_timestamp = _reduce_timestamp_to_month_granularity(scheduled_date)
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": month_timestamp},
            _COMPLETED_POST_COUNT_COLUMN_NAME,
        )

    def add_social_account(self, entity_id: str, service_name: str, username: str):
        username_key: DynamoKey = {
            "name": _PARTITION_KEY_NAME,
            "value": f"{service_name.lower()}_{username.lower()}",
        }
        global_sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": f"global",
        }
        self._data_handle.increment(
            username_key,
            global_sort_key,
            _ACTIVE_CONNECTIONS_COLUMN_NAME,
        )
        self._data_handle.increment(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": service_name},
            _SOCIAL_ACCOUNTS_COLUMN_NAME,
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
        self._data_handle.decrement(
            {
                "name": _PARTITION_KEY_NAME,
                "value": f"{service_name.lower()}_{username.lower()}",
            },
            {"name": _SORT_KEY_NAME, "value": f"global"},
            _ACTIVE_CONNECTIONS_COLUMN_NAME,
        )
        self._data_handle.decrement(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": service_name},
            _SOCIAL_ACCOUNTS_COLUMN_NAME,
            0,
        )

    def get_social_account_count(self, entity_id: str, service_name: str):
        row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": service_name},
        )
        if not row:
            return 0
        return cast(int, row[_SOCIAL_ACCOUNTS_COLUMN_NAME])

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
            0,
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
        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": principal_id}
        sort_key: DynamoKey = {"name": _SORT_KEY_NAME, "value": _FILES_SORT_KEY_VALUE}
        self._data_handle.update_int_by_delta(
            partition_key, sort_key, _FILES_SIZE_COLUMN_NAME, size
        )
        self._data_handle.increment(partition_key, sort_key, _FILES_COUNT_COLUMN_NAME)

    def delete_file(self, principal_id: str, size: int):
        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": principal_id}
        sort_key: DynamoKey = {"name": _SORT_KEY_NAME, "value": _FILES_SORT_KEY_VALUE}
        self._data_handle.update_int_by_delta(
            partition_key, sort_key, _FILES_SIZE_COLUMN_NAME, -size
        )
        self._data_handle.decrement(partition_key, sort_key, _FILES_COUNT_COLUMN_NAME)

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


def _reduce_timestamp_to_month_granularity(iso_date: str):
    date = get_datetime_from_iso_string(iso_date)
    return _reduce_datetime_to_month_granularity(date)


def _reduce_datetime_to_month_granularity(date: datetime):
    date = date.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return get_iso_time_string(date)


def _is_same_month(first_date: str, second_date: str):
    old_date = get_datetime_from_iso_string(first_date)
    new_date = get_datetime_from_iso_string(second_date)

    return old_date.year == new_date.year and old_date.month == new_date.month


def _assert_team(principal_id: str):
    if "_t" not in principal_id:
        raise AssertionError(
            f"Calling a team usage tracking operation on non-team {principal_id}"
        )


class UsageReaggregator:
    def __init__(self, usage_table_adapter: DynamoAdapter):
        self._usage_table_adapter = usage_table_adapter

    def reaggregate_scheduled_post_counts(self, entity_id: str, new_date: str):
        pass
