from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any, Literal, ReadOnly, TypedDict, cast
from zoneinfo import ZoneInfo

from api.validate import LimitChecker, RedditValidationPipeline
from api.warnings_pipeline import BulkPost, NewPostWarningInfo, PostWarningsPipeline
from shared.all_posts import AllUserVisiblePostType
from shared.config import BusinessLimits, PersonalLimits
from shared.content.filesystem import ContentFilesystem
from shared.date import get_datetime_from_iso_string, get_iso_time_string
from shared.error import InvalidInputError
from shared.importer import RedditPostImporter
from shared.pagination import CursorManager
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.reddit.authorization import AuthorizedRedditSession
from shared.reddit.post_model import (
    ComputedRedditPostRequestInfoForScheduler,
    CreateRedditPostRequest,
    CsvCreateRedditPostRequest,
    RedditPost,
)
from shared.reddit.scheduler import RedditScheduler
from shared.subscription import Subscription, SubscriptionManager
from shared.types import SimpleDateRange
from shared.usage import LimitExceededError


class _UsageImportPostFailure(TypedDict):
    title: ReadOnly[str]
    subreddit: ReadOnly[str]
    error: ReadOnly[Literal["usage"]]
    period_start: ReadOnly[str]
    period_end: ReadOnly[str]


class _ValidationImportPostFailure(TypedDict):
    title: ReadOnly[str]
    subreddit: ReadOnly[str]
    error: ReadOnly[Literal["validation"]]


_ImportPostFailure = _UsageImportPostFailure | _ValidationImportPostFailure


class PostWarnings(Exception):
    def __init__(self, warnings: dict[str, Any], *args: object) -> None:
        super().__init__(*args)
        self.warnings = warnings


class AllPostsResult(TypedDict):
    posts: Sequence[AllUserVisiblePostType]
    cursor: str | None


@dataclass(frozen=True)
class RedditHighLevelScheduler:
    scheduler: RedditScheduler
    validator: RedditValidationPipeline
    importer: RedditPostImporter
    limit_checker: LimitChecker
    cursor_manager: CursorManager
    warning_pipeline: PostWarningsPipeline
    subscription_manager: SubscriptionManager
    content_manager: ContentFilesystem

    def schedule_standalone_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        post_limits_getter: Callable[
            [Principal, Subscription | None],
            PersonalLimits | BusinessLimits,
        ],
        *,
        use_guardrails: bool = True,
        bypass_warnings: bool = False,
    ):
        if use_guardrails:
            computed_info = self.validator.validate_single_post(principal, post_request)
        else:
            computed_info = self.validator.validate_single_post_without_guardrails(
                principal, post_request
            )
        subscription = self.subscription_manager.get_subscription(principal.entity_id)
        self.limit_checker.validate_can_schedule_post(
            principal,
            post_request["scheduled_date"],
            subscription,
            post_limits_getter,
        )
        self._validate_timeslot_availability_for_account(principal, post_request, None)

        new_post_warning_info: NewPostWarningInfo = {
            "account": post_request["account"],
            "file_id": post_request["content"].get("file_id"),
            "scheduled_date": post_request["scheduled_date"],
            "subreddit": post_request["content"]["subreddit"],
        }

        if not bypass_warnings and (
            warnings := self.warning_pipeline.run_after_validation(
                principal,
                new_post=new_post_warning_info,
                existing_post=None,
                subscription=subscription,
                media_destination=computed_info["subreddit_media_destination"],
            )
        ):
            raise PostWarnings(cast(dict[str, Any], warnings))
        return self.scheduler.schedule_posts(
            principal, [(post_request, computed_info)], drafts=False, from_csv=False
        )

    def create_draft_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
    ):
        computed_info = self.validator.validate_single_post_without_guardrails(
            principal, post_request
        )
        return self.scheduler.schedule_posts(
            principal, [(post_request, computed_info)], drafts=True, from_csv=False
        )

    def edit_standalone_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        user_visible_existing_post_id: str,
        post_limits_getter: Callable[
            [Principal, Subscription | None],
            PersonalLimits | BusinessLimits,
        ],
        *,
        use_guardrails: bool = True,
        bypass_warnings: bool = False,
    ):
        # This method should also work to submit a draft post (AFAIK)
        if use_guardrails:
            computed_info = self.validator.validate_single_post(principal, post_request)
        else:
            computed_info = self.validator.validate_single_post_without_guardrails(
                principal, post_request
            )
        existing_post = self.scheduler.get_raw_post_with_encoded_id(
            principal, user_visible_existing_post_id
        )
        if not existing_post:
            error_message = "Post with update request does not exist"
            raise InvalidInputError(error_message)
        subscription = self.subscription_manager.get_subscription(principal.entity_id)
        self.limit_checker.validate_can_edit_post(
            principal,
            existing_post["scheduled_date"],
            post_request["scheduled_date"],
            subscription,
            post_limits_getter,
        )
        self._validate_timeslot_availability_for_account(
            principal, post_request, existing_post
        )

        new_post_warning_info: NewPostWarningInfo = {
            "account": post_request["account"],
            "file_id": post_request["content"].get("file_id"),
            "scheduled_date": post_request["scheduled_date"],
            "subreddit": post_request["content"]["subreddit"],
        }

        if not bypass_warnings and (
            warnings := self.warning_pipeline.run_after_validation(
                principal,
                new_post=new_post_warning_info,
                existing_post=existing_post,
                subscription=subscription,
                media_destination=computed_info["subreddit_media_destination"],
            )
        ):
            raise PostWarnings(cast(dict[str, Any], warnings))
        return self.scheduler.update_post_as_user(
            principal, (post_request, computed_info), existing_post, draft=False
        )

    def edit_draft_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        user_visible_existing_post_id: str,
    ):
        computed_info = self.validator.validate_single_post_without_guardrails(
            principal, post_request
        )
        existing_post = self.scheduler.get_raw_post_with_encoded_id(
            principal, user_visible_existing_post_id
        )
        if not existing_post or existing_post["lifecycle"] != LifecycleStatus.DRAFT:
            error_message = "Draft post does not exist"
            raise InvalidInputError(error_message)
        return self.scheduler.update_post_as_user(
            principal, (post_request, computed_info), existing_post, draft=True
        )

    def delete_post(self, principal: Principal, post_id: str):
        self.scheduler.delete_post(principal, post_id)

    def get_post(self, principal: Principal, post_id: str):
        return self.scheduler.get_post(principal, post_id)

    def get_all_posts(
        self,
        principal: Principal,
        status: LifecycleStatus | None,
        accounts: list[str],
        subreddits: list[str],
        file_id: str | None,
        limit: int,
        order: Literal["ascending", "descending"],
        date_range: SimpleDateRange | None,
        *,
        no_page: bool,
    ) -> AllPostsResult:
        posts = self.scheduler.get_posts(
            principal,
            lifecycle=status,
            accounts=accounts,
            subreddits=subreddits,
            file_id=file_id,
            limit=limit,
            order=order,
            range_=date_range,
            all_=no_page,
        )

        return {
            "posts": posts["posts"],
            "cursor": (
                self.cursor_manager.encrypt_cursor(posts["next_args"])
                if posts["next_args"] is not None
                else None
            ),
        }

    def import_posts(
        self,
        principal: Principal,
        import_id: str,
        csv_filename: str,
        entries: list[CsvCreateRedditPostRequest],
    ):
        filenames_to_file_ids_map = self.content_manager.get_file_ids_from_filenames(
            principal.id,
            [
                entry["content"]["file_id"].lower()
                for entry in entries
                if entry["content"]["file_id"] is not None
            ],
        )
        self.importer.write_pending_posts(
            principal, import_id, csv_filename, entries, filenames_to_file_ids_map
        )

    def get_open_import_sessions(
        self,
        principal: Principal,
    ):
        return self.importer.get_all_active_import_sessions(principal)

    def get_import_record(self, principal: Principal, import_session_id: str):
        return self.importer.get_import_session(principal, import_session_id)

    def get_imported_post(
        self, principal: Principal, import_session_id: str, index: int
    ):
        return self.importer.get_pending_post(principal, import_session_id, index)

    def get_imported_posts(
        self, principal: Principal, import_session_id: str, target_timezone: str
    ):
        posts = self.importer.get_imported_posts_from_session(
            principal, import_session_id
        )
        return list(
            self.validator.validate_csv_posts_for_display(
                principal, posts, import_session_id, target_timezone
            )
        )

    def get_imported_posts_subset(
        self,
        principal: Principal,
        import_session_id: str,
        indices: list[int],
        target_timezone: str,
    ):
        posts = self.importer.get_pending_posts(principal, import_session_id, indices)
        return list(
            self.validator.validate_csv_posts_for_display(
                principal, posts, import_session_id, target_timezone
            )
        )

    def update_imported_post(
        self,
        principal: Principal,
        import_session_id: str,
        index: int,
        post: CreateRedditPostRequest,
    ):
        display_data = self.validator.validate_single_post_for_display(principal, post)
        self.importer.update_post(
            principal,
            import_session_id,
            index,
            post,
        )
        return post, display_data

    def delete_imported_post(self, principal: Principal, import_id: str, index: int):
        self.importer.mark_post_as_deleted(principal, import_id, index)

    def restore_imported_post(self, principal: Principal, import_id: str, index: int):
        self.importer.mark_post_as_restored(principal, import_id, index)

    def delete_open_import_session(self, principal: Principal, import_id: str):
        self.importer.delete_import_session(principal, import_id)
        return import_id

    def accept_imported_posts(
        self,
        principal: Principal,
        import_id: str,
        target_timezone: str,
        post_limits_getter: Callable[
            [Principal, Subscription | None],
            PersonalLimits | BusinessLimits,
        ],
    ):
        accepted: list[int] = []
        to_schedule: list[
            tuple[CsvCreateRedditPostRequest, ComputedRedditPostRequestInfoForScheduler]
        ] = []

        subscription = self.subscription_manager.get_subscription(principal.entity_id)
        limit_checker = self.limit_checker.get_incremental_limit_tracker(
            principal, subscription, post_limits_getter
        )

        errors: dict[int, _ImportPostFailure] = {}
        all_posts = [
            post
            for post in self.importer.get_imported_posts_from_session(
                principal, import_id
            )
            if not post["marked_as_deleted"] and not post["marked_as_scheduled"]
        ]
        validated_posts = self.validator.validate_csv_posts(
            principal,
            all_posts,
            import_id,
            target_timezone,
        )
        for post_stub in validated_posts:
            post = post_stub["data"]
            csv_index = int(post["csv_index"])
            if post.get("errors"):
                errors[csv_index] = {
                    "title": post["content"]["title"],
                    "subreddit": post["content"]["subreddit"],
                    "error": "validation",
                }
                continue
            post["scheduled_date"] = self._compute_scheduled_date_for_import(
                post["scheduled_date"], target_timezone
            )
            if limit_checker:
                try:
                    limit_checker.push_post(post["scheduled_date"])
                except LimitExceededError as e:
                    errors[csv_index] = {
                        "title": post["content"]["title"],
                        "subreddit": post["content"]["subreddit"],
                        "error": "usage",
                        "period_start": e.period_start,
                        "period_end": e.period_end,
                    }
                    continue
            computed_data = post_stub["display"]
            if not computed_data:
                continue
            to_schedule.append((post, computed_data))
            self.importer.mark_post_as_scheduled(principal, import_id, csv_index)
            accepted.append(csv_index)

        self.scheduler.schedule_posts(
            principal, to_schedule, drafts=False, from_csv=True
        )
        self.importer.update_and_schedule_posts(
            principal,
            import_id,
            [post for post, _info in to_schedule],
        )

        if len(all_posts) == len(to_schedule):
            self.importer.delete_import_session(principal, import_id)

        return accepted, errors

    def _compute_scheduled_date_for_import(
        self, scheduled_date_template: str, target_timezone: str
    ):
        dt = get_datetime_from_iso_string(scheduled_date_template)
        dt = dt.replace(tzinfo=ZoneInfo(target_timezone)).astimezone(ZoneInfo("UTC"))
        return get_iso_time_string(dt)

    def mark_upload_as_deleted(
        self, principal: Principal, containing_user_visible_post_id: str
    ):
        self.scheduler.mark_upload_as_deleted(
            principal, containing_user_visible_post_id
        )

    def _validate_timeslot_availability_for_account(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        existing_post: RedditPost | None,
    ):
        matching_posts = self.scheduler.get_scheduled_posts_for_account_and_timeslot(
            principal, post_request["account"], post_request["scheduled_date"]
        )
        if (
            existing_post
            and existing_post["content"]["account"].lower()
            == post_request["account"].lower()
            and existing_post["scheduled_date"] == post_request["scheduled_date"]
        ):
            compare_value = 1
        else:
            compare_value = 0
        if (matching_post_count := len(matching_posts)) > compare_value:
            raise TimeslotInUseForAccountError(
                post_request["account"], matching_post_count
            )

    def get_post_warnings(
        self,
        principal: Principal,
        *,
        session: AuthorizedRedditSession,
        subreddit: str,
        account: str | None,
        scheduled_date: str | None,
        file_id: str | None,
        user_visible_existing_post_id: str | None,
    ):
        subscription = self.subscription_manager.get_subscription(principal.entity_id)
        if user_visible_existing_post_id is not None:
            existing_post = self.scheduler.get_raw_post_with_encoded_id(
                principal, user_visible_existing_post_id
            )
        else:
            existing_post = None

        new_post_warning_info: NewPostWarningInfo = {
            "account": account,
            "file_id": file_id,
            "scheduled_date": scheduled_date,
            "subreddit": subreddit,
        }

        return self.warning_pipeline.run(
            principal,
            new_post=new_post_warning_info,
            existing_post=existing_post,
            subscription=subscription,
            session=session,
        )

    def get_bulk_post_warnings(
        self,
        principal: Principal,
        *,
        session: AuthorizedRedditSession,
        posts: list[BulkPost],
        account: str | None,
        file_id: str | None,
    ):
        subscription = self.subscription_manager.get_subscription(principal.entity_id)

        return self.warning_pipeline.run_bulk(
            principal,
            account=account,
            file_id=file_id,
            new_posts=posts,
            subscription=subscription,
            session=session,
        )


class TimeslotInUseForAccountError(Exception):
    def __init__(self, account_name: str, post_count: int, *args: object) -> None:
        super().__init__(
            f"Timeslot has already been used by account {account_name}", *args
        )
        self.account_name = account_name
        self.post_count = post_count
