from datetime import datetime, timedelta
import itertools
import logging
from typing import Any, Literal, Optional, TypedDict, cast
import uuid

from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder, QueryOpArgs
from shared.error import CursorError, DisallowedOperationError, ValidationError
from shared.model import (
    DynamoStandalonePost,
    DynamoPostDeletion,
    LifecycleStatus,
    PostStatus,
)
from shared.simple_enc import decrypt_and_ub64_json, encrypt_and_b64_json
from shared.types import DateRange
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


logger = logging.getLogger(__name__)


class _AllPostsBase(TypedDict, total=False):
    cursor: str


class AllPosts(_AllPostsBase):
    posts: list[DynamoStandalonePost]


class PostScheduler:
    def __init__(
        self,
        table_name: str,
        enc_key: Optional[str] = None,
        engine: type[DynamoAdapter] = DynamoAdapter,
    ):
        self._engine = engine(table_name)
        self._enc_key = enc_key.encode("ascii") if enc_key else None

    def schedule_post(self, post: DynamoStandalonePost):
        self._engine.write(post)

    def schedule_posts(self, posts: list[DynamoStandalonePost]):
        casted_posts = cast(list[dict[str, Any]], posts)
        self._engine.batch_write(casted_posts)

    def update_post_as_user(self, post: DynamoStandalonePost):
        # Ensure existing post exists
        # TODO: This should probably happen higher in the stack
        existing_post = self.get_post(post["app_team_id"], post["sort_key"])
        if not existing_post:
            raise ValidationError("Post with update request does not exist")

        # Ensure existing post isn't already completed.
        # TODO: this should be moved to "update" as a condition expression, but that's
        # complicated atm.
        if existing_post["status"] == LifecycleStatus.COMPLETED:
            raise DisallowedOperationError("Cannot modify a completed post")

        updated_content = cast(dict[str, Any], post)
        del updated_content["date_created"]
        del updated_content["created_by"]

        # We can skip recomputing composite_key here since it's been recomputed in its base form
        self._update_post_internal(
            post["app_team_id"], post["sort_key"], updated_content
        )

    def _update_post_internal(
        self, app_team_id: str, sort_key: str, values_to_update: dict[str, Any]
    ):
        self._engine.update(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
            values_to_update,
            strict_update=True,
        )

    def get_post(self, app_team_id: str, sort_key: str):
        post = self._engine.read(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
        )
        return cast(Optional[DynamoStandalonePost], post)

    def _update_post_status(
        self,
        app_team_id: str,
        sort_key: str,
        lifecycle_status: LifecycleStatus,
        post_status: PostStatus,
        additional_values: dict[str, Any],
    ):
        # TODO: This burns a read with every update. Is there a better way?
        row = self.get_post(app_team_id, sort_key)

        if not row:
            raise RuntimeError(
                "Internal logic error. Post to mark as succeeded was not found."
            )

        updated_key = row["composite_key"].replace(row["lifecycle"], lifecycle_status)

        values_to_update = {
            "lifecycle": lifecycle_status,
            "status": post_status,
            "composite_key": updated_key,
            **additional_values,
        }

        self._update_post_internal(app_team_id, sort_key, values_to_update)

    def get_posts(
        self,
        app_team_id: str,
        context: str,
        status: Optional[str],
        accounts: list[str],
        subreddits: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
        range: Optional[DateRange],
        all: bool,
    ):
        status = f"{status.lower()}_" if status else ""
        base_key = f"post_{status}{context}_"
        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "app_team_id", "value": app_team_id},
            limit=limit,
            index_name="GroupLookupIndex" if status else "CalendarLookupIndex",
            ascending=order == "ascending",
            filters=[
                {
                    "condition": "OR",
                    "property_name": "account",
                    "values": accounts,
                },
                {
                    "condition": "OR",
                    "property_name": "contents.subreddit",
                    "values": subreddits,
                },
            ],
        )
        if range is not None:
            query_args = query_args_builder.between(
                "composite_key" if status else "calendar_key",
                base_key + range["start"],
                base_key + range.get("end", "2100-01-00T00:00:00.000Z"),
            )
        else:
            query_args = query_args_builder.begins_with(
                "composite_key" if status else "calendar_key", base_key
            )

        return self._make_get_post_query(query_args, all)

    def get_posts_subsequent_page(self, app_team_id: str, cursor: str):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor encryption key was not defined.")
        try:
            query = cast(QueryOpArgs, decrypt_and_ub64_json(cursor, self._enc_key))
        except:
            raise CursorError("Invalid cursor")

        # Reset app_team_id here to prevent a security flaw where a user could steal another's
        # cursor to access their records.
        key: DynamoKey = {"name": "app_team_id", "value": app_team_id}
        query["partition_key"] = key

        return self._make_get_post_query(query, False)

    def _make_get_post_query(self, query: QueryOpArgs, all: bool):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor encryption key was not defined.")
        if all:
            all_posts = list(
                itertools.chain.from_iterable(list(self._engine.query_all(query)))
            )
            rv = {"posts": cast(list[DynamoStandalonePost], all_posts)}
        else:
            results = self._engine.query(query)
            rv: AllPosts = {"posts": cast(list[DynamoStandalonePost], results["Items"])}
            query["last_key"] = results.get("LastEvaluatedKey")
            if results.get("LastEvaluatedKey") is not None:
                rv["cursor"] = encrypt_and_b64_json(
                    cast(dict[str, Any], query), self._enc_key
                )
        return rv

    def get_failure_count(self, app_team_id: str, context: str):
        results = self.get_posts(
            app_team_id,
            context,
            LifecycleStatus.ATTENTION,
            [],
            [],
            11,
            "ascending",
            None,
            False,
        )["posts"]
        if len(results) == 11:
            return "10+"
        return str(len(results))

    def delete_post(self, app_team_id: str, post_id: str):
        self._engine.delete_conditionally(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": post_id},
            {
                "property_name": "lifecycle",
                "value": LifecycleStatus.COMPLETED,
                "operation": "<>",
            },
        )

    def mark_post_as_succeeded(
        self, app_team_id: str, sort_key: str, posted_date: str, url: str
    ):
        return self._update_post_status(
            app_team_id,
            sort_key,
            LifecycleStatus.COMPLETED,
            PostStatus.COMPLETED,
            {"posted_date": posted_date, "url": url},
        )

    def mark_post_as_failed(self, app_team_id: str, sort_key: str, reason: str):
        return self._update_post_status(
            app_team_id,
            sort_key,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_reason": reason},
        )

    def mark_post_as_deleted(self, app_team_id: str, sort_key: str):
        return self._update_post_status(
            app_team_id,
            sort_key,
            LifecycleStatus.COMPLETED,
            PostStatus.DELETED,
            {"deletion_date": get_iso_time_string()},
        )

    def reschedule_post(
        self, app_team_id: str, sort_key: str, retry_interval_in_seconds: int
    ):
        # TODO: Save retry information, increment retry count
        return self._update_post_status(
            app_team_id,
            sort_key,
            LifecycleStatus.SCHEDULED,
            PostStatus.RESCHEDULED,
            {
                "fire_date": _compute_new_fire_date_from_interval(
                    retry_interval_in_seconds
                )
            },
        )

    def schedule_post_deletion(
        self,
        app_team_id: str,
        target_sort_key: str,
        account: str,
        url: str,
        posted_date: str,
        interval_in_hours: int,
        karma_threshold: Optional[int],
    ):
        fire_date = get_iso_time_string(
            _round_to_five_minute_interval(
                get_datetime_from_iso_string(posted_date)
                + timedelta(hours=interval_in_hours)
            )
        )

        deletion: DynamoPostDeletion = {
            "app_team_id": app_team_id,
            "sort_key": f"deletion_{target_sort_key.split('_')[-1]}",
            "target_sort_key": target_sort_key,
            "url": url,
            "karma_threshold": karma_threshold,
            "account": account,
            "fire_date": fire_date,
            "composite_key": str(uuid.UUID()),
        }
        self._engine.write(deletion)

    def cancel_post_deletion(self, app_team_id: str, post_id: str):
        sort_key = f"deletion_{post_id}"
        self._engine.delete(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": sort_key},
        )


def _compute_new_fire_date_from_interval(retry_interval_in_seconds: int):
    rn = now()
    time = rn + timedelta(minutes=5, seconds=retry_interval_in_seconds)
    time = time - timedelta(minutes=time.minute % 5)
    time = time.replace(second=0, microsecond=0)
    return get_iso_time_string(time)


def _round_to_five_minute_interval(dt: datetime):
    time = dt + timedelta(minutes=5)
    time = time - timedelta(minutes=time.minute % 5)
    time = time.replace(second=0, microsecond=0)
    return time
