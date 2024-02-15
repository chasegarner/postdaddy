from collections.abc import Iterable, Sequence
from datetime import timedelta
import logging
from typing import Any, Literal, TypedDict, cast

from shared.all_posts import AllPostRowTypes, AllPostsType, AllUserVisiblePostType
from shared.date import (
    compute_rounded_date_with_offset,
    compute_rounded_date_with_offset_iso,
    get_datetime_from_iso_string,
    get_iso_time_string,
    now,
)
from shared.dynamo import (
    ConditionError,
    DynamoAdapter,
    DynamoItemType,
    DynamoKey,
    QueryArgsBuilder,
    QueryOpArgs,
)
from shared.dynamo_expression import (
    AndExpression,
    EqExpression,
    Expression,
    NeExpression,
)
from shared.error import ConflictError, DisallowedOperationError, PreconditionError
from shared.post_model import LifecycleStatus, PostStatus
from shared.principal import Principal, SimplePrincipal
from shared.reddit.post_model import (
    CancelPostFailureCode,
    OptionalRedditSummarizedPostAnalytics,
    RedditAutoPostDeletionInfo,
    RedditPost,
    RedditPostCaveats,
    RedditPostContentUploadInfo,
    RedditPostDeletion,
    RedditSummarizedPostAnalytics,
    ScheduledRedditPost,
    SubmitPostFailureCode,
)
from shared.scheduling.shared import (
    PARTITION_KEY_NAME,
    SORT_KEY_NAME,
    decode_post_id,
    make_standalone_post_partition_key,
)
from shared.scheduling.transformer import (
    reddit as reddit_transformer,
    tiktok as tiktok_transformer,
)
from shared.types import SimpleDateRange

logger = logging.getLogger(__name__)


class AllPosts(TypedDict):
    posts: Sequence[AllUserVisiblePostType]
    next_args: QueryOpArgs | None


class PostScheduler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        date_index_name: str,
    ):
        self._engine = table_adapter
        self._date_index_name = date_index_name

    def schedule_posts(
        self,
        posts: Iterable[AllPostsType],
    ):
        self._engine.batch_write(posts)
        return [self._transform_post(post) for post in posts]

    def update_post(self, post: AllPostsType, values_to_update: dict[str, Any]):
        try:
            self._engine.update(
                {"name": PARTITION_KEY_NAME, "value": post[PARTITION_KEY_NAME]},
                {"name": SORT_KEY_NAME, "value": post[SORT_KEY_NAME]},
                values_to_update,
                strict_update=True,
            )
        except ConditionError as e:
            error_message = "Can't apply changes; post not found"
            raise ConflictError(error_message) from e

        updated_content = cast(AllPostsType, values_to_update)
        return cast(AllPostsType, {**post, **updated_content})

    def get_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = decode_post_id(user_visible_post_id)
        post = self.get_raw_post(principal, sort_key)
        if not post:
            return None
        return self._transform_post(post)

    def get_raw_post(self, principal: SimplePrincipal, sort_key: str):
        post = self._engine.read(
            make_standalone_post_partition_key(principal),
            {"name": SORT_KEY_NAME, "value": sort_key},
        )
        return cast(AllPostsType | None, post)

    def get_raw_post_with_entity_id(self, entity_id: str, sort_key: str):
        post = self._engine.read(
            {"name": PARTITION_KEY_NAME, "value": entity_id},
            {"name": SORT_KEY_NAME, "value": sort_key},
        )
        return cast(AllPostsType | None, post)

    def _transform_post(self, post: AllPostsType):
        if post["service"] == "reddit":
            return reddit_transformer.make_user_visible_post(post)
        elif post["service"] == "tiktok":
            return tiktok_transformer.make_user_visible_post(post)
        else:
            error_message = "Unknown post type"
            raise ValueError(error_message)

    def _get_and_update_post_status(
        self,
        principal: SimplePrincipal,
        sort_key: str,
        lifecycle_status: LifecycleStatus,
        post_status: PostStatus,
        additional_values: dict[str, Any],
    ):
        post = self.get_raw_post(principal, sort_key)
        if not post:
            error_message = f"Internal logic error. Post to mark as {lifecycle_status}:{post_status} was not found."
            raise RuntimeError(error_message)
        return self._update_post_status(
            post, lifecycle_status, post_status, additional_values
        )

    def _update_post_status(
        self,
        post: AllPostsType,
        lifecycle_status: LifecycleStatus,
        post_status: PostStatus,
        additional_values: dict[str, Any],
    ):
        updated_key = post["composite_key"].replace(post["lifecycle"], lifecycle_status)

        values_to_update = {
            "lifecycle": lifecycle_status,
            "status": post_status,
            "composite_key": updated_key,
            **additional_values,
        }

        return self.update_post(post, values_to_update)

    def get_posts(
        self,
        principal: SimplePrincipal,
        *,
        lifecycle: LifecycleStatus | None,
        file_id: str | None,
        filters: list[Expression] | None,
        limit: int,
        order: Literal["ascending", "descending"],
        range_: SimpleDateRange | None,
        all_: bool,
    ):
        status = f"{lifecycle}_" if lifecycle is not None else ""
        base_key = f"post_{status}{principal.context_id}_"

        if filters is not None:
            computed_filters: list[Expression] = list(filters)
        else:
            computed_filters = []

        if file_id:
            computed_filters.append(
                EqExpression("content.body.info.file_id", file_id.lower())
            )

        query_args_builder = QueryArgsBuilder(
            partition_key=make_standalone_post_partition_key(principal),
            limit=limit,
            index_name="GroupLookupIndex" if status else "CalendarLookupIndex",
            ascending=order == "ascending",
            filter=AndExpression(computed_filters) if computed_filters else None,
        )
        if range_ is None:
            query_args = query_args_builder.begins_with(
                "composite_key" if status else "calendar_key", base_key
            )
        else:
            query_args = query_args_builder.between(
                "composite_key" if status else "calendar_key",
                base_key + range_["start"],
                base_key + range_.get("end", "2100-01-00T00:00:00.000Z"),
            )

        if all_:
            return self._make_get_post_query_all(query_args)
        else:
            return self._make_get_post_query(principal, query_args)

    def query_raw_posts(self, args: QueryOpArgs):
        return self._engine.query_all(args)

    def get_dates_for_scheduled_posts(
        self,
        principal: SimplePrincipal,
    ):
        base_key = "post_scheduled_"

        query_args_builder = QueryArgsBuilder(
            partition_key=make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
        )
        query_args = query_args_builder.begins_with("composite_key", base_key)

        posts = self._make_get_post_query_all(query_args)

        return [post["date_scheduled"] for post in posts["posts"]]

    def get_posts_subsequent_page(self, principal: SimplePrincipal, args: QueryOpArgs):
        # Reset entity_id here to prevent a security flaw where a user could steal another's
        # cursor to access their records.
        key: DynamoKey = make_standalone_post_partition_key(principal)
        args["partition_key"] = key

        return self._make_get_post_query(principal, args)

    def _make_get_post_query(self, principal: SimplePrincipal, query: QueryOpArgs):
        index_name = query["index_name"]
        if not index_name:
            error_message = "Missing index"
            raise PreconditionError(error_message)
        key_name = (
            "composite_key" if index_name == "GroupLookupIndex" else "calendar_key"
        )
        key_names = {key_name, SORT_KEY_NAME}
        results, next_args = self._engine.query_paginated(
            query, query["limit"] or 25, key_names=key_names
        )
        posts = self._build_posts(
            cast(
                list[AllPostsType],
                results,
            ),
        )
        rv: AllPosts = {
            "posts": posts,
            "next_args": next_args,
        }
        return rv

    def _make_get_post_query_all(self, query: QueryOpArgs):
        index_name = query["index_name"]
        if not index_name:
            error_message = "Missing index"
            raise PreconditionError(error_message)
        all_posts = list(self._engine.query_all(query))
        posts = self._build_posts(
            cast(list[AllPostsType], all_posts),
        )
        rv: AllPosts = {
            "posts": posts,
            "next_args": None,
        }
        return rv

    def get_items_to_enqueue(
        self,
        iso_timestamp: str,
        last_key: DynamoItemType | None = None,
    ):
        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            last_key=last_key,
        )

        results = self._engine.query(query_args_builder.all())

        return cast(list[AllPostRowTypes], results["Items"]), results.get(
            "LastEvaluatedKey"
        )

    def get_scheduled_posts_for_account_and_subreddit_in_bidirectional_24_hour_window(
        self,
        principal: Principal,
        account_name: str,
        subreddit: str,
        iso_timestamp: str,
    ):
        scheduled_date = get_datetime_from_iso_string(iso_timestamp)

        lower_bound = get_iso_time_string(
            scheduled_date + timedelta(hours=-24, seconds=1)
        )
        upper_bound = get_iso_time_string(
            scheduled_date + timedelta(hours=24, seconds=-1)
        )

        minimum_sort_key = (
            f"post_{LifecycleStatus.SCHEDULED}_{principal.context_id}_{lower_bound}"
        )
        maximum_sort_key = (
            f"post_{LifecycleStatus.SCHEDULED}_{principal.context_id}_{upper_bound}"
        )

        query_args_builder = QueryArgsBuilder(
            partition_key=make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
            filter=AndExpression(
                [
                    EqExpression("content.normalized_account", account_name.lower()),
                    EqExpression("content.normalized_subreddit", subreddit.lower()),
                ]
            ),
        )
        result = list(
            self._engine.query_all(
                query_args_builder.between(
                    "composite_key", minimum_sort_key, maximum_sort_key
                )
            )
        )
        return cast(list[ScheduledRedditPost], result)

    def _build_posts(
        self,
        raw_rows: list[AllPostsType],
    ):
        return list(self._build_posts_impl(raw_rows))

    def _build_posts_impl(
        self,
        raw_rows: list[AllPostsType],
    ):
        for row in raw_rows:
            yield self._transform_post(row)

    def get_failure_count(self, principal: SimplePrincipal):
        results = self.get_posts(
            principal,
            lifecycle=LifecycleStatus.ATTENTION,
            filters=[],
            file_id=None,
            limit=11,
            order="ascending",
            range_=None,
            all_=False,
        )["posts"]
        return len(results)

    def delete_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = decode_post_id(user_visible_post_id)
        try:
            self._engine.delete_conditionally(
                make_standalone_post_partition_key(principal),
                {"name": SORT_KEY_NAME, "value": sort_key},
                NeExpression("lifecycle", LifecycleStatus.COMPLETED),
            )
        except ConditionError:
            error_message = "Cannot delete a completed post"
            raise DisallowedOperationError(error_message)

    def delete_all_scheduled_posts(
        self, principal: SimplePrincipal, created_before: str
    ):
        # TODO: Chunk this instead of requesting all at once
        created_before_datetime = get_datetime_from_iso_string(created_before)
        posts = self.get_posts(
            principal,
            lifecycle=LifecycleStatus.SCHEDULED,
            filters=None,
            file_id=None,
            limit=50,
            order="ascending",
            range_=None,
            all_=True,
        )
        self._engine.batch_delete(
            [
                {
                    PARTITION_KEY_NAME: principal.entity_id,
                    SORT_KEY_NAME: decode_post_id(post["id"]),
                }
                for post in posts["posts"]
                if get_datetime_from_iso_string(post["date_created"])
                < created_before_datetime
            ]
        )

    def mark_post_as_pending(self, post: AllPostsType):
        return self._update_post_status(
            post, LifecycleStatus.SCHEDULED, PostStatus.PENDING, {}
        )

    def mark_post_as_canceled(self, post: AllPostsType, reason: CancelPostFailureCode):
        return self._update_post_status(
            post,
            LifecycleStatus.ATTENTION,
            PostStatus.CANCELED,
            {"failure_codes": [reason]},
        )

    def mark_post_as_succeeded(
        self,
        post: RedditPost,
        posted_date: str,
        url: str,
        upload: RedditPostContentUploadInfo | None,
    ):
        default_analytics_values: RedditSummarizedPostAnalytics = {
            "score": 0,
            "comment_count": 0,
            "last_refreshed": "never",
            "times_refreshed": 0,
            "deleted": False,
            "deletion_cause": None,
        }
        return self._update_post_status(
            post,
            LifecycleStatus.COMPLETED,
            PostStatus.COMPLETED,
            {
                "posted_date": posted_date,
                "url": url,
                "caveats": [],
                "upload": upload,
                "analytics": default_analytics_values,
            },
        )

    def attach_post_caveats(self, post: RedditPost, caveats: list[RedditPostCaveats]):
        self.update_post(post, {"caveats": caveats})

    def update_post_analytics(
        self,
        entity_id: str,
        sort_key: str,
        analytics: OptionalRedditSummarizedPostAnalytics,
    ):
        self._engine.update(
            {"name": PARTITION_KEY_NAME, "value": entity_id},
            {"name": SORT_KEY_NAME, "value": sort_key},
            {"analytics": analytics},
            merge_maps=True,
        )

    def mark_post_as_failed(
        self, post: AllPostsType, reasons: list[SubmitPostFailureCode]
    ):
        return self._update_post_status(
            post,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_codes": reasons},
        )

    def unsafe_mark_post_as_failed(self, post: AllPostsType, reasons: list[str]):
        return self._update_post_status(
            post,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_codes": reasons},
        )

    def mark_post_id_as_failed(
        self,
        principal: SimplePrincipal,
        sort_key: str,
        reasons: list[SubmitPostFailureCode],
    ):
        return self._get_and_update_post_status(
            principal,
            sort_key,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_codes": reasons},
        )

    def reschedule_post(
        self, principal: SimplePrincipal, sort_key: str, retry_interval_in_seconds: int
    ):
        # TODO: Save retry information, increment retry count
        # TODO: Find a way to show the retry info to the user
        return self._get_and_update_post_status(
            principal,
            sort_key,
            LifecycleStatus.SCHEDULED,
            PostStatus.RESCHEDULED,
            {
                "fire_date": compute_rounded_date_with_offset(
                    now(), retry_interval_in_seconds
                )
            },
        )

    def schedule_post_deletion(
        self,
        entity_id: str,
        post_sort_key: str,
        post_composite_key: str,
        analytics_sort_key: str,
        account: str,
        reddit_id: str,
        posted_date: str,
        interval_in_hours: int,
        karma_threshold: int | None,
    ):
        fire_date = compute_rounded_date_with_offset_iso(
            posted_date, offset_in_seconds=(interval_in_hours * 60 * 60)
        )

        deletion: RedditPostDeletion = {
            PARTITION_KEY_NAME: entity_id,
            SORT_KEY_NAME: f"deletion_{post_sort_key.split('_')[-1]}",
            "post_sort_key": post_sort_key,
            "analytics_sort_key": analytics_sort_key,
            "composite_key": f"deletion_{post_composite_key}",
            "fire_date": fire_date,
            "type": "deletion",
            "service": "reddit",
            "deletion": {
                "reddit_id": reddit_id,
                "karma_threshold": karma_threshold,
                "account": account,
            },
        }
        self._engine.write(deletion)

        post_autodelete_info: RedditAutoPostDeletionInfo = {
            "canceled": False,
            "fire_date": fire_date,
        }

        self._engine.update(
            {"name": PARTITION_KEY_NAME, "value": entity_id},
            {"name": SORT_KEY_NAME, "value": post_sort_key},
            {"autodelete": post_autodelete_info},
        )

    def mark_delete_as_failed(self, entity_id: str, post_sort_key: str):
        self._engine.update(
            {"name": PARTITION_KEY_NAME, "value": entity_id},
            {"name": SORT_KEY_NAME, "value": post_sort_key},
            {"autodelete": {"failed": True}},
            merge_maps=True,
        )

    # TODO: Unused/unfinished
    def cancel_post_deletion(self, entity_id: str, post_id: str):
        sort_key = f"deletion_{post_id}"
        self._engine.delete(
            {"name": PARTITION_KEY_NAME, "value": entity_id},
            {"name": SORT_KEY_NAME, "value": sort_key},
        )
