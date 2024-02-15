from collections.abc import Iterable
from datetime import timedelta
from typing import Any, Literal, cast

from shared.date import get_datetime_from_iso_string, get_iso_time_string, now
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
    RawRedditPostContent,
    RedditPost,
    ScheduledRedditPost,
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
    ):
        complete_posts = [
            _create_post_from_request(
                principal, post_request, computed_data, from_csv=False, draft=drafts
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
            from_csv=False,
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

    def get_post(self, principal: Principal, user_visible_post_id: str):
        result = self._base_post_scheduler.get_post(principal, user_visible_post_id)
        if result is None:
            return None
        if result["service"] != "reddit":
            error_message = "Existing post is not a Reddit post"
            raise InvalidInputError(error_message)
        return result

    def get_raw_post(self, principal: SimplePrincipal, user_visible_post_id: str):
        sort_key = decode_post_id(user_visible_post_id)
        result = self._base_post_scheduler.get_raw_post(principal, sort_key)
        if result is None or result["service"] != "reddit":
            return None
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

    def mark_upload_as_deleted(
        self, principal: SimplePrincipal, user_visible_post_id: str
    ):
        sort_key = decode_post_id(user_visible_post_id)
        post = self.get_raw_post(principal, sort_key)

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
