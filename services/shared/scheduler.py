from collections.abc import Iterable
from datetime import timedelta
import logging
from typing import Any, Literal, TypedDict, cast

from shared import dynamo_expression
from shared.content.filesystem import UploadcareUrlGetter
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
from shared.dynamo_expression import NeExpression
from shared.error import (
    ConflictError,
    DisallowedOperationError,
    InvalidInputError,
    PreconditionError,
)
from shared.post_model import (
    AutoPostDeletionInfo,
    CancelPostFailureCode,
    CompletedDynamoStandalonePost,
    CompletedUserVisiblePost,
    ComputedPostRequestInfoForScheduler,
    CreatePostRequest,
    DraftDynamoStandalonePost,
    DynamoPostDeletion,
    DynamoStandalonePost,
    LifecycleStatus,
    OptionalRedditSummarizedPostAnalytics,
    PostCaveats,
    PostContentUploadInfo,
    PostStatus,
    RawPostContent,
    RedditRowTypes,
    RedditSummarizedPostAnalytics,
    ScheduledDynamoStandalonePost,
    SubmitPostFailureCode,
    UserVisiblePost,
    UserVisiblePostContent,
)
from shared.principal import Principal, SimplePrincipal
from shared.types import SimpleDateRange
from shared.util import make_short_uuid

_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sort_key"

logger = logging.getLogger(__name__)

_media_url_resolver = UploadcareUrlGetter()


class AllPosts(TypedDict):
    posts: list[UserVisiblePost]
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
        principal: Principal,
        post_requests: Iterable[
            tuple[CreatePostRequest, ComputedPostRequestInfoForScheduler]
        ],
        *,
        drafts: bool,
    ):
        complete_posts = [
            _create_post_from_request(
                principal, post_request, computed_data, from_csv=False, draft=drafts
            )
            for post_request, computed_data in post_requests
        ]
        self._engine.batch_write(complete_posts)
        return [_make_user_visible_post(post) for post in complete_posts]

    def update_post_as_user(
        self,
        principal: Principal,
        post: tuple[CreatePostRequest, ComputedPostRequestInfoForScheduler],
        user_visible_post_id: str,
        *,
        draft: bool,
    ):
        try:
            existing_sort_key = _decode_post_id(user_visible_post_id)
            _prefix, existing_post_id = existing_sort_key.split("_")
        except Exception:
            return None
        post_request, computed_data = post
        complete_post = _create_post_from_request(
            principal,
            post_request,
            computed_data,
            from_csv=False,
            existing_post_id=existing_post_id,
            draft=draft,
        )
        existing_post = self.get_raw_post(principal, complete_post[_SORT_KEY_NAME])
        if not existing_post:
            error_message = "Post with update request does not exist"
            raise InvalidInputError(error_message)

        # Ensure existing post isn't already completed.
        # TODO: this should be moved to "update" as a condition expression, but that's
        # complicated atm.
        if existing_post["lifecycle"] == LifecycleStatus.COMPLETED:
            error_message = "Cannot modify a completed post"
            raise DisallowedOperationError(error_message)

        if (
            existing_post["lifecycle"] != LifecycleStatus.DRAFT
            and existing_post["status"] == PostStatus.PENDING
        ):
            is_stuck_post = get_datetime_from_iso_string(existing_post["fire_date"]) < (
                now() + timedelta(minutes=5)
            )
            if not is_stuck_post:
                error_message = (
                    "This post cannot be edited since it's already submitted for upload"
                )
                raise DisallowedOperationError(error_message)

        updated_content = cast(dict[str, Any], complete_post)
        del updated_content["date_created"]
        del updated_content["created_by"]

        # We can skip recomputing composite_key here since it's been recomputed in its base form
        merged_post = self._update_post_internal(existing_post, updated_content)
        return _make_user_visible_post(merged_post)

    def _update_post_internal(
        self, post: DynamoStandalonePost, values_to_update: dict[str, Any]
    ):
        try:
            self._engine.update(
                {"name": _PARTITION_KEY_NAME, "value": post[_PARTITION_KEY_NAME]},
                {"name": _SORT_KEY_NAME, "value": post[_SORT_KEY_NAME]},
                values_to_update,
                strict_update=True,
            )
        except ConditionError as e:
            error_message = "Can't apply changes; post not found"
            raise ConflictError(error_message) from e

        updated_content = cast(DynamoStandalonePost, values_to_update)
        return cast(DynamoStandalonePost, {**post, **updated_content})

    def get_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = _decode_post_id(user_visible_post_id)
        post = self.get_raw_post(principal, sort_key)
        if not post:
            return None
        if post["lifecycle"] is LifecycleStatus.COMPLETED:
            return _make_user_visible_completed_post(post)
        return _make_user_visible_post(post)

    def get_raw_post(self, principal: SimplePrincipal, sort_key: str):
        post = self._engine.read(
            _make_standalone_post_partition_key(principal),
            {"name": _SORT_KEY_NAME, "value": sort_key},
        )
        return cast(DynamoStandalonePost | None, post)

    def get_raw_post_with_entity_id(self, entity_id: str, sort_key: str):
        post = self._engine.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
        )
        return cast(DynamoStandalonePost | None, post)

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
        post: DynamoStandalonePost,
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

        return self._update_post_internal(post, values_to_update)

    def get_posts(
        self,
        principal: SimplePrincipal,
        *,
        lifecycle: LifecycleStatus | None,
        accounts: list[str],
        subreddits: list[str],
        file_id: str | None,
        limit: int,
        order: Literal["ascending", "descending"],
        range_: SimpleDateRange | None,
        all_: bool,
    ):
        status = f"{lifecycle}_" if lifecycle is not None else ""
        base_key = f"post_{status}{principal.context_id}_"

        filters: list[dynamo_expression.Expression] = []

        if accounts:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression(
                            "content.normalized_account", account.lower()
                        )
                        for account in accounts
                    ]
                )
            )
        if subreddits:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression(
                            "content.normalized_subreddit", subreddit.lower()
                        )
                        for subreddit in subreddits
                    ]
                )
            )
        if file_id:
            filters.append(
                dynamo_expression.EqExpression(
                    "content.body.info.file_id", file_id.lower()
                )
            )

        query_args_builder = QueryArgsBuilder(
            partition_key=_make_standalone_post_partition_key(principal),
            limit=limit,
            index_name="GroupLookupIndex" if status else "CalendarLookupIndex",
            ascending=order == "ascending",
            filter=dynamo_expression.AndExpression(filters) if filters else None,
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

    def get_dates_for_scheduled_posts(
        self,
        principal: SimplePrincipal,
    ):
        base_key = "post_scheduled_"

        query_args_builder = QueryArgsBuilder(
            partition_key=_make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
        )
        query_args = query_args_builder.begins_with("composite_key", base_key)

        posts = self._make_get_post_query_all(query_args)

        return [post["date_scheduled"] for post in posts["posts"]]

    def get_posts_subsequent_page(self, principal: SimplePrincipal, args: QueryOpArgs):
        # Reset entity_id here to prevent a security flaw where a user could steal another's
        # cursor to access their records.
        key: DynamoKey = _make_standalone_post_partition_key(principal)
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
        key_names = {key_name, _SORT_KEY_NAME}
        results, next_args = self._engine.query_paginated(
            query, query["limit"] or 25, key_names=key_names
        )
        posts = self._build_posts(
            cast(
                list[DynamoStandalonePost],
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
            cast(list[DynamoStandalonePost], all_posts),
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

        return cast(list[RedditRowTypes], results["Items"]), results.get(
            "LastEvaluatedKey"
        )

    def get_scheduled_posts_for_account_and_timeslot(
        self, principal: Principal, account_name: str, iso_timestamp: str
    ):
        composite_key_prefix = (
            f"post_{LifecycleStatus.SCHEDULED}_{principal.context_id}_{iso_timestamp}_"
        )
        query_args_builder = QueryArgsBuilder(
            partition_key=_make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
            filter=dynamo_expression.EqExpression(
                "content.normalized_account", account_name.lower()
            ),
        )
        result = list(
            self._engine.query_all(
                query_args_builder.begins_with("composite_key", composite_key_prefix)
            )
        )
        return cast(list[ScheduledDynamoStandalonePost], result)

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
            partition_key=_make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
            filter=dynamo_expression.AndExpression(
                [
                    dynamo_expression.EqExpression(
                        "content.normalized_account", account_name.lower()
                    ),
                    dynamo_expression.EqExpression(
                        "content.normalized_subreddit", subreddit.lower()
                    ),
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
        return cast(list[ScheduledDynamoStandalonePost], result)

    def _build_posts(
        self,
        raw_rows: list[DynamoStandalonePost],
    ):
        return list(self._build_posts_impl(raw_rows))

    def _build_posts_impl(
        self,
        raw_rows: list[DynamoStandalonePost],
    ):
        for row in raw_rows:
            if row["lifecycle"] == LifecycleStatus.COMPLETED:
                yield _make_user_visible_completed_post(row)
            else:
                yield _make_user_visible_post(row)

    def get_failure_count(self, principal: SimplePrincipal):
        results = self.get_posts(
            principal,
            lifecycle=LifecycleStatus.ATTENTION,
            accounts=[],
            subreddits=[],
            file_id=None,
            limit=11,
            order="ascending",
            range_=None,
            all_=False,
        )["posts"]
        return len(results)

    def delete_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = _decode_post_id(user_visible_post_id)
        try:
            self._engine.delete_conditionally(
                _make_standalone_post_partition_key(principal),
                {"name": _SORT_KEY_NAME, "value": sort_key},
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
            accounts=[],
            subreddits=[],
            file_id=None,
            limit=50,
            order="ascending",
            range_=None,
            all_=True,
        )
        self._engine.batch_delete(
            [
                {
                    _PARTITION_KEY_NAME: principal.entity_id,
                    _SORT_KEY_NAME: _decode_post_id(post["id"]),
                }
                for post in posts["posts"]
                if get_datetime_from_iso_string(post["date_created"])
                < created_before_datetime
            ]
        )

    def mark_post_as_pending(self, post: DynamoStandalonePost):
        return self._update_post_status(
            post, LifecycleStatus.SCHEDULED, PostStatus.PENDING, {}
        )

    def mark_post_as_canceled(
        self, post: DynamoStandalonePost, reason: CancelPostFailureCode
    ):
        return self._update_post_status(
            post,
            LifecycleStatus.ATTENTION,
            PostStatus.CANCELED,
            {"failure_codes": [reason]},
        )

    def mark_post_as_succeeded(
        self,
        post: DynamoStandalonePost,
        posted_date: str,
        url: str,
        upload: PostContentUploadInfo | None,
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

    def attach_post_caveats(
        self, post: DynamoStandalonePost, caveats: list[PostCaveats]
    ):
        self._update_post_internal(post, {"caveats": caveats})

    def update_post_analytics(
        self,
        entity_id: str,
        sort_key: str,
        analytics: OptionalRedditSummarizedPostAnalytics,
    ):
        self._engine.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {"analytics": analytics},
            merge_maps=True,
        )

    def mark_post_as_failed(
        self, post: DynamoStandalonePost, reasons: list[SubmitPostFailureCode]
    ):
        return self._update_post_status(
            post,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_codes": reasons},
        )

    def unsafe_mark_post_as_failed(
        self, post: DynamoStandalonePost, reasons: list[str]
    ):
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

    def mark_upload_as_deleted(
        self, principal: SimplePrincipal, user_visible_post_id: str
    ):
        sort_key = _decode_post_id(user_visible_post_id)
        post = self.get_raw_post(principal, sort_key)

        if not post:
            return None

        upload_data = post["upload"]

        if upload_data is None:
            return None

        return self._update_post_internal(
            post, {"upload": {**upload_data, "deleted": True}}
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

        deletion: DynamoPostDeletion = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: f"deletion_{post_sort_key.split('_')[-1]}",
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

        post_autodelete_info: AutoPostDeletionInfo = {
            "canceled": False,
            "fire_date": fire_date,
        }

        self._engine.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": post_sort_key},
            {"autodelete": post_autodelete_info},
        )

    def mark_delete_as_failed(self, entity_id: str, post_sort_key: str):
        self._engine.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": post_sort_key},
            {"autodelete": {"failed": True}},
            merge_maps=True,
        )

    # TODO: Unused/unfinished
    def cancel_post_deletion(self, entity_id: str, post_id: str):
        sort_key = f"deletion_{post_id}"
        self._engine.delete(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
        )


def _create_post_from_request(
    principal: Principal,
    request: CreatePostRequest,
    computed_data: ComputedPostRequestInfoForScheduler,
    *,
    draft: bool,
    from_csv: bool,
    existing_post_id: str | None = None,
) -> ScheduledDynamoStandalonePost | DraftDynamoStandalonePost:
    post_type = "standalone"
    secondary_post_type = "post"

    post_id = existing_post_id or make_short_uuid()
    scheduled_date = request["scheduled_date"]
    current_date = get_iso_time_string()
    deletion_options = request.get("deletion_options")
    inner_content = request["content"]

    if link := inner_content.get("link"):
        content: RawPostContent = {"type": "link", "link": link}
    elif inner_content.get("file_id") and (
        media_info := computed_data.get("media_file_info")
    ):
        content = {"type": "media", "info": media_info}
    else:
        text = inner_content.get("text") or ""
        content = {"type": "text", "text": text}

    comments = inner_content.get("comments")

    flair_data = computed_data.get("flair")
    if flair_data:
        flair_id = flair_data["id"]
    else:
        flair_id = None

    if draft:
        dict_version: DraftDynamoStandalonePost | ScheduledDynamoStandalonePost = {
            _PARTITION_KEY_NAME: _make_standalone_post_partition_key_value(principal),
            _SORT_KEY_NAME: f"{post_type}_{post_id}",
            "composite_key": f"{secondary_post_type}_{LifecycleStatus.DRAFT}_{principal.context_id}_{current_date}_{post_id}",
            "calendar_key": f"{secondary_post_type}_{principal.context_id}_{current_date}_{post_id}",
            "scheduled_date": scheduled_date,
            "date_updated": current_date,
            "created_by": principal.user.id,
            "lifecycle": LifecycleStatus.DRAFT,
            "status": "draft",
            "context_id": principal.context_id,
            "last_updated_by": principal.user.id,
            "date_created": current_date,
            "posted_date": None,
            "id": post_id,
            "type": post_type,
            "service": "reddit",
            "url": None,
            "deletion_options": None,
            "content": {
                "account": request["account"],
                "normalized_account": request["account"].lower(),
                "spoilers": inner_content["spoilers"],
                "original_content": inner_content["original_content"],
                "nsfw": inner_content["nsfw"],
                "flair": flair_id,
                "title": inner_content["title"],
                "body": content,
                "subreddit": computed_data["subreddit_display_name"],
                "normalized_subreddit": inner_content["subreddit"].lower(),
                "send_replies_to_inbox": inner_content["send_replies_to_inbox"],
                "comments": comments if comments else [],
            },
            "from_csv": from_csv,
            "caveats": [],
            "upload": None,
        }
        if deletion_options is not None:
            dict_version["deletion_options"] = {
                "karma_threshold": deletion_options.get("karma_threshold"),
                "interval_in_hours": deletion_options["interval_in_hours"],
            }
    else:
        dict_version: DraftDynamoStandalonePost | ScheduledDynamoStandalonePost = {
            _PARTITION_KEY_NAME: _make_standalone_post_partition_key_value(principal),
            _SORT_KEY_NAME: f"{post_type}_{post_id}",
            "composite_key": f"{secondary_post_type}_{LifecycleStatus.SCHEDULED}_{principal.context_id}_{scheduled_date}_{post_id}",
            "calendar_key": f"{secondary_post_type}_{principal.context_id}_{scheduled_date}_{post_id}",
            "scheduled_date": scheduled_date,
            "fire_date": scheduled_date,
            "date_updated": current_date,
            "created_by": principal.user.id,
            "lifecycle": LifecycleStatus.SCHEDULED,
            "status": PostStatus.SCHEDULED,
            "context_id": principal.context_id,
            "last_updated_by": principal.user.id,
            "date_created": current_date,
            "posted_date": None,
            "id": post_id,
            "type": post_type,
            "service": "reddit",
            "url": None,
            "deletion_options": None,
            "content": {
                "account": request["account"],
                "normalized_account": request["account"].lower(),
                "spoilers": inner_content["spoilers"],
                "original_content": inner_content["original_content"],
                "nsfw": inner_content["nsfw"],
                "flair": flair_id,
                "title": inner_content["title"],
                "body": content,
                "subreddit": computed_data["subreddit_display_name"],
                "normalized_subreddit": inner_content["subreddit"].lower(),
                "send_replies_to_inbox": inner_content["send_replies_to_inbox"],
                "comments": comments if comments else [],
            },
            "from_csv": from_csv,
            "caveats": [],
            "upload": None,
        }
        if deletion_options is not None:
            dict_version["deletion_options"] = {
                "karma_threshold": deletion_options.get("karma_threshold"),
                "interval_in_hours": deletion_options["interval_in_hours"],
            }
    return dict_version


def _make_user_visible_post(post: DynamoStandalonePost) -> UserVisiblePost:
    user_visible_post_content = _make_user_visible_post_content(post)
    if post["lifecycle"] == LifecycleStatus.SCHEDULED:
        return {
            "id": _encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.SCHEDULED,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
        }
    elif post["lifecycle"] == LifecycleStatus.ATTENTION:
        return {
            "id": _encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.ATTENTION,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
            "date_attempted": post["fire_date"],
            "failure_codes": post["failure_codes"],
        }
    elif post["lifecycle"] == LifecycleStatus.COMPLETED:
        return _make_user_visible_completed_post(post)
    else:
        return {
            "id": _encode_post_id(post),
            "content": user_visible_post_content,
            "date_created": post["date_created"],
            "date_updated": post["date_updated"],
            "date_scheduled": post["scheduled_date"],
            "status": cast(Any, post["status"]),
            "lifecycle": LifecycleStatus.DRAFT,
            "deletion_options": post["deletion_options"],
            "account": post["content"]["account"],
        }


def _make_user_visible_completed_post(
    post: CompletedDynamoStandalonePost,
) -> CompletedUserVisiblePost:
    post_id = _encode_post_id(post)
    if post["status"] != LifecycleStatus.COMPLETED:
        logger.error("Post %s should be completed, but it's not", post_id)
    return {
        "id": post_id,
        "content": _make_user_visible_post_content(post),
        "date_created": post["date_created"],
        "date_updated": post["date_updated"],
        "date_scheduled": post["scheduled_date"],
        "date_posted": post.get("posted_date") or post["fire_date"],
        "status": cast(Any, post["status"]),
        "lifecycle": LifecycleStatus.COMPLETED,
        "deletion_options": post["deletion_options"],
        "account": post["content"]["account"],
        "link": cast(str, post["url"]),
        "caveats": post["caveats"],
        "score": post["analytics"]["score"],
        "comments": post["analytics"]["comment_count"],
        "last_refreshed": post["analytics"]["last_refreshed"],
        "deleted": post["analytics"]["deleted"],
        "deletion_cause": post["analytics"]["deletion_cause"],
        "upload": post["upload"],
    }


def _encode_post_id(post: DynamoStandalonePost):
    prefix = _TYPE_TO_ENCODING_PREFIX[post["type"]]
    return f"{prefix}{post['id']}"


def _decode_post_id(id_: str):
    prefix, short_post_id = id_[:1], id_[1:]
    type_ = _ENCODING_PREFIX_TO_TYPE[prefix]
    return f"{type_}_{short_post_id}"


_TYPE_TO_ENCODING_PREFIX = {"standalone": "s"}

_ENCODING_PREFIX_TO_TYPE = {
    value: key for key, value in _TYPE_TO_ENCODING_PREFIX.items()
}


def _make_user_visible_post_content(post: DynamoStandalonePost):
    # TODO: This is dangerous because it overrides type-checking
    post_content = post["content"]
    if post_content["body"]["type"] == "media":
        url = _media_url_resolver.get_preview_url(
            post_content["body"]["info"]["file_id"],
            post_content["body"]["info"]["transforms"],
            post_content["body"]["info"]["file_type"],
        )
        user_visible_post_content = {
            **post_content,
            "body": {
                "type": "media",
                "info": {
                    "url": url,
                    "file_id": post_content["body"]["info"]["file_id"],
                    "file_type": post_content["body"]["info"]["file_type"],
                    "mime_type": post_content["body"]["info"]["mime_type"],
                },
            },
        }
    else:
        user_visible_post_content = post_content
    return cast(UserVisiblePostContent, user_visible_post_content)


def _make_standalone_post_partition_key(principal: SimplePrincipal) -> DynamoKey:
    return {
        "name": _PARTITION_KEY_NAME,
        "value": _make_standalone_post_partition_key_value(principal),
    }


def _make_standalone_post_partition_key_value(principal: SimplePrincipal):
    return principal.entity_id
