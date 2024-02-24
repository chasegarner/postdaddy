from collections.abc import Iterable
from datetime import timedelta
from typing import Any, Literal, cast

from shared.date import (
    compute_rounded_date_with_offset_iso,
    get_datetime_from_iso_string,
    get_iso_time_string,
    now,
)
from shared.dynamo import QueryArgsBuilder
from shared.dynamo_expression import (
    AndExpression,
    EqExpression,
    Expression,
    OrExpression,
)
from shared.error import DisallowedOperationError, InvalidInputError, PreconditionError
from shared.post_model import LifecycleStatus, PostStatus
from shared.principal import Principal, SimplePrincipal
from shared.reddit.post_model import (
    ComputedRedditPostRequestInfoForScheduler,
    CreateRedditPostRequest,
    DraftRedditPost,
    OptionalRedditSummarizedPostAnalytics,
    RawRedditPostContent,
    RedditAutoPostDeletionInfo,
    RedditPost,
    RedditPostCaveats,
    RedditPostContentUploadInfo,
    RedditPostDeletionParameters,
    RedditSummarizedPostAnalytics,
    ScheduledRedditPost,
    SubmitPostFailureCode,
)
from shared.scheduling.scheduler import PostScheduler
from shared.scheduling.shared import (
    PARTITION_KEY_NAME,
    SORT_KEY_NAME,
    decode_post_id,
    make_standalone_post_partition_key,
    make_standalone_post_partition_key_value,
)
from shared.scheduling.transformer import reddit as reddit_transformer
from shared.types import SimpleDateRange
from shared.util import make_short_uuid


class RedditScheduler:
    def __init__(self, post_scheduler: PostScheduler):
        self._base_post_scheduler = post_scheduler

    def schedule_posts(
        self,
        principal: Principal,
        post_requests: Iterable[
            tuple[CreateRedditPostRequest, ComputedRedditPostRequestInfoForScheduler]
        ],
        *,
        drafts: bool,
        from_csv: bool,
    ):
        complete_posts = [
            _create_post_from_request(
                principal, post_request, computed_data, from_csv=from_csv, draft=drafts
            )
            for post_request, computed_data in post_requests
        ]
        return self._base_post_scheduler.schedule_posts(complete_posts)

    def update_post_as_user(
        self,
        principal: Principal,
        post: tuple[CreateRedditPostRequest, ComputedRedditPostRequestInfoForScheduler],
        previous_version: RedditPost,
        *,
        draft: bool,
    ):
        _prefix, existing_post_id = previous_version["sort_key"].split("_")
        post_request, computed_data = post
        complete_post = _create_post_from_request(
            principal,
            post_request,
            computed_data,
            from_csv=previous_version["from_csv"],
            existing_post_id=existing_post_id,
            draft=draft,
        )

        # Ensure existing post isn't already completed.
        # TODO: this should be moved to "update" as a condition expression, but that's
        # complicated atm.
        if previous_version["lifecycle"] == LifecycleStatus.COMPLETED:
            error_message = "Cannot modify a completed post"
            raise DisallowedOperationError(error_message)

        if (
            previous_version["lifecycle"] != LifecycleStatus.DRAFT
            and previous_version["status"] == PostStatus.PENDING
        ):
            is_stuck_post = get_datetime_from_iso_string(
                previous_version["fire_date"]
            ) < (now() + timedelta(minutes=5))
            if not is_stuck_post:
                error_message = (
                    "This post cannot be edited since it's already submitted for upload"
                )
                raise DisallowedOperationError(error_message)

        updated_content = cast(dict[str, Any], complete_post)
        del updated_content["date_created"]
        del updated_content["created_by"]

        # We can skip recomputing composite_key here since it's been recomputed in its base form
        merged_post = self._base_post_scheduler.update_post(
            previous_version, updated_content
        )

        if merged_post["service"] != "reddit":
            error_message = "Updated post was not a Reddit post?"
            raise PreconditionError(error_message)

        return reddit_transformer.make_user_visible_post(merged_post)

    def update_post_analytics(
        self,
        entity_id: str,
        sort_key: str,
        analytics: OptionalRedditSummarizedPostAnalytics,
    ):
        return self._base_post_scheduler.update_post_analytics(
            entity_id, sort_key, analytics
        )

    def get_post(self, principal: Principal, user_visible_post_id: str):
        result = self._base_post_scheduler.get_post(principal, user_visible_post_id)
        if result is None:
            return None
        if result["service"] != "reddit":
            error_message = "Existing post is not a Reddit post"
            raise InvalidInputError(error_message)
        return result

    def get_raw_post_with_sort_key(self, principal: SimplePrincipal, sort_key: str):
        result = self._base_post_scheduler.get_raw_post(principal, sort_key)
        if result is None or result["service"] != "reddit":
            return None
        return result

    def get_raw_post_with_encoded_id(
        self, principal: SimplePrincipal, user_visible_post_id: str
    ):
        sort_key = decode_post_id(user_visible_post_id)
        return self.get_raw_post_with_sort_key(principal, sort_key)

    def get_raw_post_with_entity_id(self, entity_id: str, sort_key: str):
        result = self._base_post_scheduler.get_raw_post_with_entity_id(
            entity_id, sort_key
        )
        if result is not None and result["service"] != "reddit":
            error_message = "Existing post is not a Reddit post"
            raise InvalidInputError(error_message)
        return result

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
        filters: list[Expression] = []
        if accounts:
            filters.append(
                OrExpression(
                    [
                        EqExpression("content.normalized_account", account.lower())
                        for account in accounts
                    ]
                )
            )
        if subreddits:
            filters.append(
                OrExpression(
                    [
                        EqExpression("content.normalized_subreddit", subreddit.lower())
                        for subreddit in subreddits
                    ]
                )
            )
        return self._base_post_scheduler.get_posts(
            principal,
            lifecycle=lifecycle,
            filters=filters,
            file_id=file_id,
            limit=limit,
            order=order,
            range_=range_,
            all_=all_,
        )

    def delete_post(self, principal: Principal, post_id: str):
        self._base_post_scheduler.delete_post(principal, post_id)

    def attach_post_caveats(self, post: RedditPost, caveats: list[RedditPostCaveats]):
        self._base_post_scheduler.attach_post_caveats(post, caveats)

    def schedule_post_deletion(
        self,
        entity_id: str,
        *,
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

        deletion_parameters: RedditPostDeletionParameters = {
            "reddit_id": reddit_id,
            "karma_threshold": karma_threshold,
            "account": account,
        }

        post_appended_deletion_info: RedditAutoPostDeletionInfo = {
            "canceled": False,
            "fire_date": fire_date,
        }

        return self._base_post_scheduler.schedule_post_deletion(
            entity_id,
            post_sort_key=post_sort_key,
            post_composite_key=post_composite_key,
            analytics_sort_key=analytics_sort_key,
            fire_date=fire_date,
            service="reddit",
            deletion_parameters=deletion_parameters,
            post_appended_deletion_info=post_appended_deletion_info,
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
        result = self._base_post_scheduler.mark_post_as_succeeded(
            post,
            posted_date,
            url,
            {
                "upload": upload,
                "analytics": default_analytics_values,
            },
        )
        if result["service"] != "reddit":
            error_message = "There's no way this isn't a Reddit post"
            raise PreconditionError(error_message)
        return result

    def mark_post_as_failed(
        self, post: RedditPost, reasons: list[SubmitPostFailureCode]
    ):
        return self._base_post_scheduler.mark_post_as_failed(post, reasons)

    def unsafe_mark_post_as_failed(self, post: RedditPost, reasons: list[str]):
        return self._base_post_scheduler.unsafe_mark_post_as_failed(post, reasons)

    def mark_post_id_as_failed(
        self,
        principal: SimplePrincipal,
        sort_key: str,
        reasons: list[SubmitPostFailureCode],
    ):
        return self._base_post_scheduler.mark_post_id_as_failed(
            principal, sort_key, reasons
        )

    def reschedule_post(
        self, principal: SimplePrincipal, sort_key: str, retry_interval_in_seconds: int
    ):
        return self._base_post_scheduler.reschedule_post(
            principal, sort_key, retry_interval_in_seconds
        )

    def mark_upload_as_deleted(
        self, principal: SimplePrincipal, user_visible_post_id: str
    ):
        post = self.get_raw_post_with_encoded_id(principal, user_visible_post_id)

        if not post:
            return None

        if post["lifecycle"] != LifecycleStatus.COMPLETED:
            return None

        if post["service"] != "reddit":
            return None

        upload_data = post["upload"]

        if upload_data is None:
            return None

        return self._base_post_scheduler.update_post(
            post, {"upload": {**upload_data, "deleted": True}}
        )

    def mark_delete_as_failed(self, entity_id: str, post_sort_key: str):
        return self._base_post_scheduler.mark_delete_as_failed(entity_id, post_sort_key)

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
            self._base_post_scheduler.query_raw_posts(
                query_args_builder.between(
                    "composite_key", minimum_sort_key, maximum_sort_key
                )
            )
        )
        return cast(list[ScheduledRedditPost], result)

    def get_scheduled_posts_for_account_and_timeslot(
        self, principal: Principal, account_name: str, iso_timestamp: str
    ):
        composite_key_prefix = (
            f"post_{LifecycleStatus.SCHEDULED}_{principal.context_id}_{iso_timestamp}_"
        )
        query_args_builder = QueryArgsBuilder(
            partition_key=make_standalone_post_partition_key(principal),
            index_name="GroupLookupIndex",
            # TODO: When creating an index per social media service, remove this AndExpression and replace with the index sort key rule
            filter=AndExpression(
                [
                    EqExpression("service", "reddit"),
                    EqExpression("content.normalized_account", account_name.lower()),
                ]
            ),
        )
        result = list(
            self._base_post_scheduler.query_raw_posts(
                query_args_builder.begins_with("composite_key", composite_key_prefix)
            )
        )
        return cast(list[ScheduledRedditPost], result)


def _create_post_from_request(
    principal: Principal,
    request: CreateRedditPostRequest,
    computed_data: ComputedRedditPostRequestInfoForScheduler,
    *,
    draft: bool,
    from_csv: bool,
    existing_post_id: str | None = None,
) -> ScheduledRedditPost | DraftRedditPost:
    post_type = "standalone"
    secondary_post_type = "post"

    post_id = existing_post_id or make_short_uuid()
    scheduled_date = request["scheduled_date"]
    current_date = get_iso_time_string()
    deletion_options = request.get("deletion_options")
    inner_content = request["content"]

    if link := inner_content.get("link"):
        content: RawRedditPostContent = {"type": "link", "link": link}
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
        dict_version: DraftRedditPost | ScheduledRedditPost = {
            PARTITION_KEY_NAME: make_standalone_post_partition_key_value(principal),
            SORT_KEY_NAME: f"{post_type}_{post_id}",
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
        }
        if deletion_options is not None:
            dict_version["deletion_options"] = {
                "karma_threshold": deletion_options.get("karma_threshold"),
                "interval_in_hours": deletion_options["interval_in_hours"],
            }
    else:
        dict_version: DraftRedditPost | ScheduledRedditPost = {
            PARTITION_KEY_NAME: make_standalone_post_partition_key_value(principal),
            SORT_KEY_NAME: f"{post_type}_{post_id}",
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
        }
        if deletion_options is not None:
            dict_version["deletion_options"] = {
                "karma_threshold": deletion_options.get("karma_threshold"),
                "interval_in_hours": deletion_options["interval_in_hours"],
            }
    return dict_version
