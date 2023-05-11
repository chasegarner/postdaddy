from collections.abc import Iterable
import logging
from typing import Any, Literal, TypedDict, cast

from shared import dynamo_expression
from shared.analytics import PostAnalyticsRow
from shared.content.filesystem import UploadcareUrlGetter
from shared.dynamo import DynamoAdapter, DynamoKey, QueryArgsBuilder, QueryOpArgs
from shared.error import (
    CursorError,
    DisallowedOperationError,
    InvalidInputError,
    PreconditionError,
)
from shared.post_model import (
    CompletedUserVisiblePost,
    ComputedPostRequestInfo,
    CreatePostRequest,
    DynamoPostDeletion,
    DynamoStandalonePost,
    LifecycleStatus,
    PostStatus,
    RawPostContent,
    UserVisiblePost,
    UserVisiblePostContent,
)
from shared.principal import Principal, SimplePrincipal
from shared.simple_enc import decrypt_and_ub64_json, encrypt_and_b64_json
from shared.thirdparty.imgur import ImgurClient
from shared.types import DateRange
from shared.util import (
    compute_rounded_date_with_offset,
    compute_rounded_date_with_offset_iso,
    get_iso_time_string,
    make_short_uuid,
    now,
)

_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sort_key"
_IMGUR_POST_PREFIX = "imgur_upload_"

logger = logging.getLogger(__name__)

_media_url_resolver = UploadcareUrlGetter()


class AllPosts(TypedDict):
    posts: list[UserVisiblePost]
    cursor: str | None


class RawImgurRecord(TypedDict):
    entity_id: str
    sort_key: str
    composite_key: str
    posted_as: str
    attached_to: str
    imgur_delete_hash: str


class ImgurRecord(TypedDict):
    link: str
    posted_as: str


class ImgurRecords(TypedDict):
    records: list[ImgurRecord]
    cursor: str | None


class PostScheduler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        date_index_name: str,
        *,
        imgur_client: ImgurClient | None = None,
        enc_key: bytes | None = None,
    ):
        self._engine = table_adapter
        self._date_index_name = date_index_name
        self._imgur_client = imgur_client
        self._enc_key = enc_key if enc_key else None

    def schedule_posts(
        self,
        principal: Principal,
        post_requests: Iterable[tuple[CreatePostRequest, ComputedPostRequestInfo]],
    ):
        complete_posts = [
            _create_post_from_request(principal, post_request, computed_data, False)
            for post_request, computed_data in post_requests
        ]
        self._engine.batch_write(complete_posts)
        return [_make_user_visible_post(post) for post in complete_posts]

    def update_post_as_user(
        self,
        principal: Principal,
        post: tuple[CreatePostRequest, ComputedPostRequestInfo],
        user_visible_post_id: str,
    ):
        try:
            existing_sort_key = _decode_post_id(user_visible_post_id)
            _prefix, existing_post_id = existing_sort_key.split("_")
        except:
            return None
        post_request, computed_data = post
        complete_post = _create_post_from_request(
            principal, post_request, computed_data, False, existing_post_id
        )
        existing_post = self.get_raw_post(principal, complete_post[_SORT_KEY_NAME])
        if not existing_post:
            raise InvalidInputError("Post with update request does not exist")

        # Ensure existing post isn't already completed.
        # TODO: this should be moved to "update" as a condition expression, but that's
        # complicated atm.
        if existing_post["status"] == LifecycleStatus.COMPLETED:
            raise DisallowedOperationError("Cannot modify a completed post")

        updated_content = cast(dict[str, Any], complete_post)
        del updated_content["date_created"]
        del updated_content["created_by"]

        # We can skip recomputing composite_key here since it's been recomputed in its base form
        self._update_post_internal(existing_post, updated_content)

        updated_content = cast(DynamoStandalonePost, updated_content)

        merged_post: DynamoStandalonePost = {**existing_post, **updated_content}

        return _make_user_visible_post(merged_post)

    def _update_post_internal(
        self, post: DynamoStandalonePost, values_to_update: dict[str, Any]
    ):
        self._engine.update(
            {"name": _PARTITION_KEY_NAME, "value": post[_PARTITION_KEY_NAME]},
            {"name": _SORT_KEY_NAME, "value": post[_SORT_KEY_NAME]},
            values_to_update,
            strict_update=True,
        )

    def get_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = _decode_post_id(user_visible_post_id)
        post = self.get_raw_post(principal, sort_key)
        if not post:
            return None
        return _make_user_visible_post(post)

    def get_raw_post(self, principal: SimplePrincipal, sort_key: str):
        post = self._engine.read(
            _make_standalone_post_partition_key(principal),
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
            raise RuntimeError(
                f"Internal logic error. Post to mark as {lifecycle_status}:{post_status} was not found."
            )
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

        self._update_post_internal(post, values_to_update)

    def get_posts(
        self,
        principal: SimplePrincipal,
        status: str | None,
        accounts: list[str],
        subreddits: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
        range_: DateRange | None,
        all_: bool,
    ):
        status = f"{status.lower()}_" if status else ""
        base_key = f"post_{status}{principal.context_id}_"

        filter_: dynamo_expression.Expression | None
        if accounts and subreddits:
            filter_ = dynamo_expression.AndExpression(
                [
                    dynamo_expression.OrExpression(
                        [
                            dynamo_expression.EqExpression(
                                "normalized_account", account.lower()
                            )
                            for account in accounts
                        ]
                    ),
                    dynamo_expression.OrExpression(
                        [
                            dynamo_expression.EqExpression(
                                "contents.normalized_subreddit", subreddit.lower()
                            )
                            for subreddit in subreddits
                        ]
                    ),
                ]
            )
        elif accounts and not subreddits:
            filter_ = dynamo_expression.OrExpression(
                [
                    dynamo_expression.EqExpression(
                        "normalized_account", account.lower()
                    )
                    for account in accounts
                ]
            )
        elif subreddits and not accounts:
            filter_ = dynamo_expression.OrExpression(
                [
                    dynamo_expression.EqExpression(
                        "contents.normalized_subreddit", subreddit.lower()
                    )
                    for subreddit in subreddits
                ]
            )
        else:
            filter_ = None

        query_args_builder = QueryArgsBuilder(
            partition_key=_make_standalone_post_partition_key(principal),
            limit=limit,
            index_name="GroupLookupIndex" if status else "CalendarLookupIndex",
            ascending=order == "ascending",
            filter=filter_,
        )
        if range_ is not None:
            query_args = query_args_builder.between(
                "composite_key" if status else "calendar_key",
                base_key + range_["start"],
                base_key + range_.get("end", "2100-01-00T00:00:00.000Z"),
            )
        else:
            query_args = query_args_builder.begins_with(
                "composite_key" if status else "calendar_key", base_key
            )

        return self._make_get_post_query(principal, query_args, all_)

    def get_dates_for_scheduled_posts(
        self,
        principal: SimplePrincipal,
    ):
        base_key = f"post_scheduled_"

        query_args_builder = QueryArgsBuilder(
            partition_key=_make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
        )
        query_args = query_args_builder.begins_with("composite_key", base_key)

        posts = self._make_get_post_query(principal, query_args, True)

        return [post["date_scheduled"] for post in posts["posts"]]

    def get_posts_subsequent_page(self, principal: SimplePrincipal, cursor: str):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor encryption key was not defined.")
        try:
            query = cast(QueryOpArgs, decrypt_and_ub64_json(cursor, self._enc_key))
        except:
            raise CursorError("Invalid cursor")

        # Reset entity_id here to prevent a security flaw where a user could steal another's
        # cursor to access their records.
        key: DynamoKey = _make_standalone_post_partition_key(principal)
        query["partition_key"] = key

        return self._make_get_post_query(principal, query, False)

    def _make_get_post_query(
        self, principal: SimplePrincipal, query: QueryOpArgs, all_: bool
    ):
        index_name = query["index_name"]
        if not index_name:
            raise PreconditionError("Missing index")
        key_name = (
            "composite_key" if index_name == "GroupLookupIndex" else "calendar_key"
        )
        if all_:
            all_posts = list(self._engine.query_all(query))
            posts = self._build_posts(
                principal,
                cast(list[DynamoStandalonePost | PostAnalyticsRow], all_posts),
                index_name,
                key_name,
                query["ascending"],
            )
            rv = {
                "posts": posts,
                "cursor": None,
            }
        else:
            if self._enc_key is None:
                raise ValueError(
                    "Internal error. Cursor encryption key was not defined."
                )
            results = self._engine.query(query)
            posts = self._build_posts(
                principal,
                cast(
                    list[DynamoStandalonePost | PostAnalyticsRow],
                    results["Items"],
                ),
                index_name,
                key_name,
                query["ascending"],
            )
            query["last_key"] = results.get("LastEvaluatedKey")
            if results.get("LastEvaluatedKey") is not None:  # type: ignore
                cursor = encrypt_and_b64_json(
                    cast(dict[str, Any], query), self._enc_key
                )
            else:
                cursor = None
            rv: AllPosts = {
                "posts": posts,
                "cursor": cursor,
            }
        return rv

    # TODO: Make typings more specific, only return results.items and results.lastEvaluatedKey
    def get_items_to_enqueue(
        self,
        iso_timestamp: str,
        last_key: dict[str, Any] | None = None,
    ):
        query_args_builder = QueryArgsBuilder(
            partition_key={"name": "fire_date", "value": iso_timestamp},
            index_name=self._date_index_name,
            last_key=last_key,
        )

        results = self._engine.query(query_args_builder.all())

        return results

    # I hate this solution but it'll do for now
    def _build_posts(
        self,
        principal: SimplePrincipal,
        raw_rows: list[DynamoStandalonePost | PostAnalyticsRow],
        index_name: str,
        key_name: str,
        ascending: bool,
    ):
        if ascending:
            return self._build_posts_ascending(
                principal, raw_rows, index_name, key_name
            )
        return self._build_posts_descending(principal, raw_rows, index_name, key_name)

    def _build_posts_ascending(
        self,
        principal: SimplePrincipal,
        raw_rows: list[DynamoStandalonePost | PostAnalyticsRow],
        index_name: str,
        key_name: str,
    ):
        posts: list[UserVisiblePost] = []
        last_post: DynamoStandalonePost | None = None

        for i in range(len(raw_rows)):
            current_row = raw_rows[i]

            if current_row["type"] == "standalone":
                last_post = current_row
                if current_row["lifecycle"] == LifecycleStatus.COMPLETED:
                    logger.warning(
                        "Content id %s has lifecycle completed", current_row["id"]
                    )
                    # On a query boundary. This batch contains the completed row, but not its corresponding analytics,
                    # so pull in the analytics as a separate operation.
                    if i == (len(raw_rows) - 1):
                        logger.warning(
                            "Content id %s is on a boundary", current_row["id"]
                        )
                        analytics = self._engine.read_from_index(
                            index_name=index_name,
                            partition_key=_make_standalone_post_partition_key(
                                principal
                            ),
                            sort_key={
                                "name": key_name,
                                "value": current_row[key_name] + "_analytics",
                            },
                            type_=PostAnalyticsRow,
                        )
                        if analytics:
                            logger.warning(
                                "Analytics not found for content on boundary"
                            )
                            posts.append(
                                _make_user_visible_completed_post(
                                    current_row, analytics
                                )
                            )
                        else:
                            logger.warning("Analytics found for content on boundary")
                            posts.append(_make_user_visible_post(current_row))
                    else:
                        # If for some reason a completed post has no analytics row, go ahead and add it
                        next_row = raw_rows[i + 1]
                        if next_row["type"] != "analytics":
                            posts.append(_make_user_visible_post(current_row))
                            logger.warning(
                                "No analytics row found for id %s", current_row["id"]
                            )
                else:
                    logger.warning("Content id %s is not completed", current_row["id"])
                    posts.append(_make_user_visible_post(current_row))
            elif current_row["type"] == "analytics":
                if last_post:
                    logger.warning(
                        "Found analytics row %s", current_row[_SORT_KEY_NAME]
                    )
                    posts.append(
                        _make_user_visible_completed_post(last_post, current_row)
                    )
                else:
                    # This should only happen if our cursor starts on an analytics row
                    logger.warning("Query started on an analytics row")
                    pass
                last_post = None

        return posts

    def _build_posts_descending(
        self,
        principal: SimplePrincipal,
        raw_rows: list[DynamoStandalonePost | PostAnalyticsRow],
        index_name: str,
        key_name: str,
    ):
        posts: list[UserVisiblePost] = []
        last_analytics: PostAnalyticsRow | None = None

        for i in range(len(raw_rows)):
            current_row = raw_rows[i]

            if current_row["type"] == "standalone":
                if current_row["lifecycle"] == LifecycleStatus.COMPLETED:
                    if last_analytics:
                        posts.append(
                            _make_user_visible_completed_post(
                                current_row, last_analytics
                            )
                        )
                    else:
                        posts.append(_make_user_visible_post(current_row))
                else:
                    posts.append(_make_user_visible_post(current_row))
                last_analytics = None
            elif current_row["type"] == "analytics":
                last_analytics = current_row
                if i == (len(raw_rows) - 1):
                    logger.warning(
                        "Analytics id %s is on a boundary", current_row[_SORT_KEY_NAME]
                    )
                    row_key = cast(str, current_row[key_name])
                    completed_post = self._engine.read_from_index(
                        index_name=index_name,
                        partition_key=_make_standalone_post_partition_key(principal),
                        sort_key={
                            "name": key_name,
                            "value": row_key.removesuffix("_analytics"),
                        },
                        type_=DynamoStandalonePost,
                    )
                    if completed_post:
                        posts.append(
                            _make_user_visible_completed_post(
                                completed_post, current_row
                            )
                        )
                    else:
                        logger.error("Found orphaned analytics row %s", current_row)

        return posts

    def get_failure_count(self, principal: SimplePrincipal):
        results = self.get_posts(
            principal,
            LifecycleStatus.ATTENTION,
            [],
            [],
            11,
            "ascending",
            None,
            False,
        )["posts"]
        return len(results)

    def delete_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = _decode_post_id(user_visible_post_id)
        self._engine.delete_conditionally(
            _make_standalone_post_partition_key(principal),
            {"name": _SORT_KEY_NAME, "value": sort_key},
            {
                "property_name": "lifecycle",
                "value": LifecycleStatus.COMPLETED,
                "operation": "<>",
            },
        )

    # def delete_all_scheduled_posts(self, entity_id: str, context: str):
    #     posts = self.get_posts(
    #         entity_id, context, "scheduled", [], [], 50, "ascending", None, True
    #     )
    #     logger.warning("Posts to delete: %s", posts)
    #     self._engine.batch_delete(
    #         [
    #             {"entity_id": post["entity_id"], _SORT_KEY_NAME: post[_SORT_KEY_NAME]}
    #             for post in posts["posts"]
    #         ]
    #     )

    def mark_post_as_pending(self, post: DynamoStandalonePost):
        return self._update_post_status(
            post, LifecycleStatus.SCHEDULED, PostStatus.PENDING, {}
        )

    def mark_post_as_canceled(self, post: DynamoStandalonePost):
        return self._update_post_status(
            post, LifecycleStatus.ATTENTION, PostStatus.CANCELED, {}
        )

    def mark_post_as_succeeded(
        self,
        principal: SimplePrincipal,
        sort_key: str,
        posted_date: str,
        url: str,
        caveats: list[str],
    ):
        return self._get_and_update_post_status(
            principal,
            sort_key,
            LifecycleStatus.COMPLETED,
            PostStatus.COMPLETED,
            {"posted_date": posted_date, "url": url, "caveats": caveats},
        )

    def mark_post_as_failed(
        self, principal: SimplePrincipal, sort_key: str, reason: str
    ):
        return self._get_and_update_post_status(
            principal,
            sort_key,
            LifecycleStatus.ATTENTION,
            PostStatus.FAILED,
            {"failure_reason": reason},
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
            _SORT_KEY_NAME: f"deletion_{analytics_sort_key.split('_')[-1]}",
            "analytics_sort_key": analytics_sort_key,
            "reddit_id": reddit_id,
            "karma_threshold": karma_threshold,
            "account": account,
            "fire_date": fire_date,
            "composite_key": make_short_uuid(),
            "type": "deletion",
        }
        self._engine.write(deletion)

    # TODO: Unused/unfinished
    def cancel_post_deletion(self, entity_id: str, post_id: str):
        sort_key = f"deletion_{post_id}"
        self._engine.delete(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": sort_key},
        )

    def write_imgur_record(
        self,
        entity_id: str,
        context_id: str,
        attached_to: str,
        posted_as: str,
        imgur_link: str,
        imgur_delete_hash: str,
    ):
        imgur_record: RawImgurRecord = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: f"{_IMGUR_POST_PREFIX}{imgur_link}",
            "composite_key": f"{_IMGUR_POST_PREFIX}{context_id}_{get_iso_time_string()}_{imgur_delete_hash}",
            "attached_to": attached_to,
            "posted_as": posted_as,
            "imgur_delete_hash": imgur_delete_hash,
        }
        self._engine.write(imgur_record)

    def get_imgur_posts(self, entity_id: str, context_id: str):
        if not self._enc_key:
            raise PreconditionError("Missing key")

        query_args = QueryArgsBuilder(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            index_name="GroupLookupIndex",
        ).begins_with("composite_key", f"{_IMGUR_POST_PREFIX}{context_id}_")
        return self._get_imgur_posts(query_args, self._enc_key)

    def get_imgur_posts_subsequent(self, entity_id: str, cursor: str):
        if self._enc_key is None:
            raise ValueError("Internal error. Cursor key is not defined.")
        try:
            query = cast(QueryOpArgs, decrypt_and_ub64_json(cursor, self._enc_key))
        except:
            raise CursorError("Invalid cursor")

        if query["partition_key"]["value"] != entity_id:
            raise DisallowedOperationError("Invalid cursor")

        return self._get_imgur_posts(query, self._enc_key)

    def _get_imgur_posts(self, query_args: QueryOpArgs, key: bytes) -> ImgurRecords:
        results = self._engine.query(query_args)

        if results.get("LastEvaluatedKey") is not None:  # type: ignore
            query_args["last_key"] = results.get("LastEvaluatedKey")
            cursor = encrypt_and_b64_json(cast(dict[str, Any], query_args), key)
        else:
            cursor = None

        items = cast(list[RawImgurRecord], results["Items"])

        return {
            "records": [
                {
                    "link": item[_SORT_KEY_NAME].removeprefix(_IMGUR_POST_PREFIX),
                    "posted_as": item["posted_as"],
                }
                for item in items
            ],
            "cursor": cursor,
        }

    def delete_imgur_post(self, entity_id: str, link: str):
        if not self._imgur_client:
            raise PreconditionError("Not connected to Imgur")

        partition_key: DynamoKey = {"name": _PARTITION_KEY_NAME, "value": entity_id}
        sort_key: DynamoKey = {
            "name": _SORT_KEY_NAME,
            "value": f"{_IMGUR_POST_PREFIX}{link}",
        }

        imgur_record = cast(
            RawImgurRecord | None, self._engine.read(partition_key, sort_key)
        )
        if not imgur_record:
            return

        result = self._imgur_client.delete_media(imgur_record["imgur_delete_hash"])

        if result:
            self._engine.delete(partition_key, sort_key)

        return result


def _create_post_from_request(
    principal: Principal,
    request: CreatePostRequest,
    computed_data: ComputedPostRequestInfo,
    from_csv: bool,
    existing_post_id: str | None = None,
) -> DynamoStandalonePost:
    post_type = "standalone"
    secondary_post_type = "post"

    post_id = existing_post_id or make_short_uuid()
    lifecycle_status = LifecycleStatus.SCHEDULED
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

    dict_version: DynamoStandalonePost = {
        _PARTITION_KEY_NAME: _make_standalone_post_partition_key_value(principal),
        _SORT_KEY_NAME: f"{post_type}_{post_id}",
        "composite_key": f"{secondary_post_type}_{lifecycle_status}_{principal.context_id}_{scheduled_date}_{post_id}",
        "calendar_key": f"{secondary_post_type}_{principal.context_id}_{scheduled_date}_{post_id}",
        "scheduled_date": scheduled_date,
        "fire_date": scheduled_date,
        "date_updated": current_date,
        "created_by": principal.user_id,
        "lifecycle": lifecycle_status,
        "status": PostStatus.SCHEDULED,
        "context_id": principal.context_id,
        "last_updated_by": principal.user_id,
        "date_created": current_date,
        "posted_date": None,
        "account": request["account"],
        "normalized_account": request["account"].lower(),
        "id": post_id,
        "type": post_type,
        "service": "reddit",
        "url": None,
        "failure_reason": None,
        "deletion_options": None,
        "content": {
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
            "account": post["account"],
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
            "account": post["account"],
            "date_attempted": post["fire_date"],
            "failure_reason": cast(str, post["failure_reason"]),
        }
    else:
        return _make_user_visible_completed_post(post, None)


def _make_user_visible_completed_post(
    post: DynamoStandalonePost, analytics: PostAnalyticsRow | None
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
        "account": post["account"],
        "link": cast(str, post["url"]),
        "caveats": post["caveats"],
        "score": analytics["score"] if analytics else 0,
        "comments": analytics["comment_count"] if analytics else 0,
        "last_refreshed": analytics["last_refreshed"] if analytics else "never",
        "deleted": analytics["deleted"] if analytics else False,
        "deletion_cause": analytics["deletion_cause"] if analytics else None,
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
            post_content["body"]["info"]["mime_type"],
        )
        user_visible_post_content = {
            **post_content,
            "body": {
                "type": "media",
                "info": {
                    "url": url,
                    "file_id": post_content["body"]["info"]["file_id"],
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
