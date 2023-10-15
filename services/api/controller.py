import abc
from collections.abc import Callable, Mapping
from contextlib import contextmanager
from datetime import datetime
import functools
import logging
from typing import Any, Literal, TypedDict
from zoneinfo import ZoneInfo

from api.validate import RedditValidationPipeline
from shared.analytics import AnalyticsManager, DateRange as AnalyticsDateRange
from shared.config import LimitsModel
from shared.content.filesystem import (
    ContentClassification,
    ContentFilesystem,
    ContentFilters,
    ContentType,
    FileDoesNotExistError,
    FilenameInUseError,
    FileRecord,
    FileSortBy,
    InvalidTagValueError,
    TagLimitExceededError,
    TooManyTagsError,
)
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer
from shared.deletion import ContentDeleter, EventAlreadyRunningError
from shared.dynamo import QueryOpArgs
from shared.emails import EmailUpdater
from shared.error import (
    ConflictError,
    InvalidInputError,
    LimitError,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
    ServiceUnavaliableError,
)
from shared.event_manager import EventManager
from shared.flags import FlagAccessor, UserFlag
from shared.importer import RedditPostImporter
from shared.marketing.model import MarketingEmailType
from shared.pagination import CursorManager
from shared.post_model import (
    ComputedPostRequestInfoForScheduler,
    CreatePostRequest,
    CsvCreatePostRequest,
    LifecycleStatus,
    ThirdPartyUploadProvider,
)
from shared.principal import Principal
from shared.reddit.authorization import (
    InitiateConnectionError,
    NonExistentConnectionError,
    RedditAuthorizationResponse,
    RedditConnectionsAccessor,
    RedditServiceUnavaliableError,
)
from shared.reddit.client import RedditSecret
from shared.reddit.file_metadata import (
    RedditMetadataManager,
    RedditPostDestinationFilter,
)
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.reddit.subreddits import SubredditManager
from shared.reddit.validator import ContentValidator
from shared.scheduler import PostScheduler
from shared.settings import SettingsAccessor
from shared.subscription import Subscription, SubscriptionManager
from shared.teams import Permission, TeamManager, TeamMetadata, require
from shared.thirdparty.imgvault import authorizer as imgvault_authorizer
from shared.thirdparty.imgvault.api import ImgvaultKey
from shared.thirdparty.imgvault.uploader import DeletionInfo
from shared.thirdparty.redgifs import authorizer as redgifs_authorizer
from shared.types import SimpleDateRange
from shared.uploads import UploadHandler
from shared.usage import LimitExceededError, UsageLimitTracker, UsageManager
from shared.user import User, UserManager
from shared.util import get_datetime_from_iso_string, get_gravitar, get_iso_time_string

logger = logging.getLogger(__name__)


class _InnerFilesCursor(TypedDict):
    query: QueryOpArgs
    sr: None


class _FilesCursor(TypedDict):
    files: list[FileRecord]
    cursor: str | None


class _UsageImportPostFailure(TypedDict):
    title: str
    subreddit: str
    error: Literal["usage"]
    period_start: str
    period_end: str


class _ValidationImportPostFailure(TypedDict):
    title: str
    subreddit: str
    error: Literal["validation"]


_ImportPostFailure = _UsageImportPostFailure | _ValidationImportPostFailure


class Controller(metaclass=abc.ABCMeta):
    def __init__(
        self,
        *,
        connections_accessor: RedditConnectionsAccessor,
        settings_accessor: SettingsAccessor,
        subscription_manager: SubscriptionManager,
        post_scheduler: PostScheduler,
        usage_manager: UsageManager,
        importer: RedditPostImporter,
        reddit_secret: RedditSecret,
        event_manager: EventManager,
        team_manager: TeamManager,
        email_updater: EmailUpdater,
        analytics_manager: AnalyticsManager,
        subreddit_manager: SubredditManager,
        uc_authorizer: UcAuthorizer,
        content_manager: ContentFilesystem,
        reddit_metadata_manager: RedditMetadataManager,
        tag_manager: TagManager,
        content_validator: ContentValidator,
        validation_pipeline: RedditValidationPipeline,
        account_filter_tracker: CategoryFilterTracker,
        subreddit_filter_tracker: CategoryFilterTracker,
        user_manager: UserManager,
        flag_accessor: FlagAccessor,
        redgifs_connections_accessor: redgifs_authorizer.RedgifsConnectionsAccessor,
        imgur_uploader: UploadHandler[None, str],
        redgifs_uploader_builder: Callable[[str], UploadHandler[str, str]],
        imgvault_connections_accessor: imgvault_authorizer.ImgvaultConnectionsAccessor,
        imgvault_uploader_builder: Callable[
            [ImgvaultKey], UploadHandler[ImgvaultKey, DeletionInfo]
        ],
        cursor_manager: CursorManager,
        content_deleter: ContentDeleter,
    ):
        self._reddit_accessor = connections_accessor
        self._settings_accessor = settings_accessor
        self._subscription_manager = subscription_manager
        self._post_scheduler = post_scheduler
        self._usage_manager = usage_manager
        self._importer = importer
        self._reddit_secret = reddit_secret
        self._event_manager = event_manager
        self._team_manager = team_manager
        self._email_updater = email_updater
        self._analytics_manager = analytics_manager
        self._subreddit_manager = subreddit_manager
        self._uc_authorizer = uc_authorizer
        self._content_manager = content_manager
        self._reddit_metadata_manager = reddit_metadata_manager
        self._tag_manager = tag_manager
        self._content_validator = content_validator
        self._validation_pipeline = validation_pipeline
        self._account_filter_tracker = account_filter_tracker
        self._subreddit_filter_tracker = subreddit_filter_tracker
        self._user_manager = user_manager
        self._flag_accessor = flag_accessor
        self._redgifs_connections_accessor = redgifs_connections_accessor
        self._imgur_uploader = imgur_uploader
        self._imgvault_connections_accessor = imgvault_connections_accessor
        self._redgifs_uploader_builder = redgifs_uploader_builder
        self._imgvault_uploader_builder = imgvault_uploader_builder
        self._cursor_manager = cursor_manager
        self._content_deleter = content_deleter

    # @functools.cached_property
    def subscription(self, principal: Principal):
        return self._subscription_manager.get_subscription(principal.entity_id)

    def has_subscription_comp_offer(self, principal: Principal):
        return (
            self._subscription_manager.get_complimentary_subscription_offer(
                principal.entity_id
            )
            is not None
        )

    def get_subscription_limits(
        self,
        principal: Principal,
        subscription: Subscription | None,
        limits_config: LimitsModel,
    ):
        return self._subscription_manager.get_limits(
            subscription, limits_config, principal.user.email_verified
        )

    @require(Permission.SCHEDULE_POSTS)
    def schedule_standalone_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        limits_config: LimitsModel,
        *,
        use_guardrails: bool = True,
    ):
        # TODO (PD-15): Generate a list of warnings if "ignore_warnings" is False. Cancel and
        # return the warnings if any exist.
        if use_guardrails:
            computed_info = self._validation_pipeline.validate_single_post(
                principal, post_request
            )
        else:
            computed_info = (
                self._validation_pipeline.validate_single_post_without_guardrails(
                    principal, post_request
                )
            )
        self.vaidate_can_schedule_post(
            principal, post_request["scheduled_date"], limits_config
        )
        return self._post_scheduler.schedule_posts(
            principal, [(post_request, computed_info)]
        )

    def _get_post_warnings(self, principal: Principal, post: CreatePostRequest):
        warnings: list[str] = []
        if file_id := post["content"]["file_id"]:
            duplicates = (
                self._reddit_metadata_manager.get_all_file_post_instances_for_subreddit(
                    principal.id, file_id, post["content"]["subreddit"]
                )
            )
            # TODO (PD-15): Make thorough error messaging
            if duplicates:
                warnings.append(
                    "This media has been posted to the same Subreddit before"
                )

        return warnings

    @require(Permission.EDIT_POSTS)
    def edit_standalone_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        limits_config: LimitsModel,
        existing_post_id: str,
        *,
        use_guardrails: bool = True,
    ):
        if use_guardrails:
            computed_info = self._validation_pipeline.validate_single_post(
                principal, post_request
            )
        else:
            computed_info = (
                self._validation_pipeline.validate_single_post_without_guardrails(
                    principal, post_request
                )
            )
        existing_post = self.get_standalone_post(principal, existing_post_id)
        if not existing_post:
            raise InvalidInputError("Post with update request does not exist")
        self.validate_can_edit_post(
            principal,
            existing_post["date_scheduled"],
            post_request["scheduled_date"],
            limits_config,
        )
        return self._post_scheduler.update_post_as_user(
            principal, (post_request, computed_info), existing_post_id
        )

    @require(Permission.DELETE_POSTS)
    def delete_scheduled_post(self, principal: Principal, post_id: str):
        self._post_scheduler.delete_post(principal, post_id)

    def get_standalone_post(self, principal: Principal, post_id: str):
        return self._post_scheduler.get_post(principal, post_id)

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
        no_page: bool,
    ):
        posts = self._post_scheduler.get_posts(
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
            "cursor": self._cursor_manager.encrypt_cursor(posts["next_args"])
            if posts["next_args"] is not None
            else None,
        }

    def get_all_posts_subsequent(self, principal: Principal, cursor: str):
        args = self._cursor_manager.decrypt_cursor(cursor, QueryOpArgs)
        posts = self._post_scheduler.get_posts_subsequent_page(principal, args)

        return {
            "posts": posts["posts"],
            "cursor": self._cursor_manager.encrypt_cursor(posts["next_args"])
            if posts["next_args"] is not None
            else None,
        }

    def get_failed_post_count(self, principal: Principal):
        return self._post_scheduler.get_failure_count(principal)

    def vaidate_can_schedule_post(
        self,
        principal: Principal,
        scheduled_date: str,
        limits_config: LimitsModel,
    ):
        monthly_post_limit = self._get_monthly_post_limit_for_user(
            principal, limits_config
        )
        if monthly_post_limit is None:
            return
        UsageLimitTracker(
            self._usage_manager, principal.entity_id, monthly_post_limit
        ).validate_can_schedule_post(scheduled_date)

    def validate_can_edit_post(
        self,
        principal: Principal,
        old_scheduled_date: str,
        new_scheduled_date: str,
        limits_config: LimitsModel,
    ):
        monthly_post_limit = self._get_monthly_post_limit_for_user(
            principal, limits_config
        )
        if monthly_post_limit is None:
            return
        UsageLimitTracker(
            self._usage_manager, principal.entity_id, monthly_post_limit
        ).validate_can_edit_post(old_scheduled_date, new_scheduled_date)

    def _get_monthly_post_limit_for_user(
        self, principal: Principal, limits_config: LimitsModel
    ):
        subscription = self.subscription(principal)
        subscription_limits = self.get_subscription_limits(
            principal, subscription, limits_config
        )
        return subscription_limits["monthly_posts"]

    def get_post_analytics(
        self,
        principal: Principal,
        target_timezone: str,
        start_date: datetime,
        end_date: datetime,
        accounts: list[str] | None,
        subreddits: list[str] | None,
    ):
        date_range = AnalyticsDateRange(start_date, end_date)
        return self._analytics_manager.get_all_analytics_aggregated_by_day(
            principal,
            ZoneInfo(target_timezone),
            date_range,
            accounts,
            subreddits,
        )

    def can_link_new_social_account(
        self,
        principal: Principal,
        limits_config: LimitsModel,
        service_name: Literal["reddit", "redgifs"],
    ):
        subscription = self.subscription(principal)
        account_limit = self.get_subscription_limits(
            principal, subscription, limits_config
        )["reddit_accounts"]
        if not account_limit:
            return True
        return (
            self._usage_manager.get_social_account_count(
                principal.entity_id, service_name
            )
            < account_limit
        )

    @abc.abstractmethod
    def can_access_reddit_account(
        self, principal: Principal, account_name: str
    ) -> bool:
        raise NotImplementedError

    @require(Permission.ADD_REDDIT_ACCOUNTS)
    def initiate_connect_reddit_account(self, principal: Principal):
        try:
            url = self._reddit_accessor.initiate_account_connection(principal)
        except InitiateConnectionError:
            raise PreconditionError("Error initiating Reddit account connection")
        return url

    def initiate_connect_service_reddit_account(self, account_identifier: str):
        try:
            url = self._reddit_accessor.initiate_service_connection(account_identifier)
        except InitiateConnectionError:
            raise PreconditionError("Error initiating Reddit account connection")
        return url

    @require(Permission.ADD_REDDIT_ACCOUNTS)
    def connect_reddit_account(
        self,
        principal: Principal,
        authorization_response: RedditAuthorizationResponse,
        limits_config: LimitsModel,
        blacklist: set[str],
    ):
        relink_only = not self.can_link_new_social_account(
            principal, limits_config, "reddit"
        )
        return self._reddit_accessor.create_connection(
            principal.entity_id,
            principal.user.id,
            authorization_response,
            blacklist=blacklist,
            relink_only=relink_only,
        )

    def connect_service_reddit_account(
        self,
        account_identifier: str,
        authorization_response: RedditAuthorizationResponse,
    ):
        return self._reddit_accessor.create_service_connection(
            account_identifier, authorization_response
        )

    def get_connected_reddit_accounts(self, principal: Principal):
        return self._reddit_accessor.get_accounts(principal.entity_id)

    def get_service_reddit_account_names(self, names: list[str]):
        return {
            name: self._reddit_accessor.get_service_account_name(name) for name in names
        }

    def get_reddit_account_settings(self, principal: Principal, username: str):
        try:
            return self._reddit_accessor.get_account_settings(
                principal.entity_id, username
            )
        except NonExistentConnectionError:
            raise ResourceNotFoundError("Reddit account connection not found")

    def get_redgifs_account_settings(self, principal: Principal, username: str):
        try:
            return self._redgifs_connections_accessor.get_settings_for_account(
                principal, username
            )
        except redgifs_authorizer.AuthorizationNotFoundError:
            raise ResourceNotFoundError("RedGIFs account connection not found")

    @require(Permission.DELETE_REDDIT_ACCOUNTS)
    def delete_reddit_account_connection(
        self, principal: Principal, account_username: str
    ):
        self.unlink_reddit_and_redgifs_account(principal, account_username)
        return self._reddit_accessor.delete_connection(
            principal.entity_id, account_username
        )

    def delete_service_reddit_account_connection(self, account_identifier: str):
        self._reddit_accessor.delete_service_connection(account_identifier)

    def initiate_connect_redgifs_account(self, principal: Principal):
        try:
            url = self._redgifs_connections_accessor.initiate_account_connection(
                principal
            )
        except InitiateConnectionError:
            raise PreconditionError("Error initiating Reddit account connection")
        return url

    def connect_redgifs_account(
        self, response: Mapping[str, str], limits_config: LimitsModel
    ):
        (
            principal,
            authorization,
        ) = self._redgifs_connections_accessor.build_authorization(response)
        relink_only = not self.can_link_new_social_account(
            principal, limits_config, "redgifs"
        )
        return self._redgifs_connections_accessor.complete_connection(
            principal, authorization, relink_only=relink_only
        )

    def get_connected_redgifs_accounts(self, principal: Principal):
        return self._redgifs_connections_accessor.get_connected_accounts(principal)

    def delete_redgifs_account_connection(self, principal: Principal, username: str):
        connected_reddit_accounts = self.get_redgifs_account_settings(
            principal, username
        )["linked_reddit_accounts"]

        for reddit_username in connected_reddit_accounts:
            self._unlink_reddit_account_from_redgifs(principal, reddit_username)

        return self._redgifs_connections_accessor.delete_connection(principal, username)

    def get_scheduled_post_count_with_period(
        self,
        principal: Principal,
        date_to_query: datetime,
    ):
        return self._usage_manager.get_post_count_with_period(
            principal.entity_id, date_to_query, "scheduled"
        )

    def get_scheduled_post_count_for_period(
        self, principal: Principal, date_to_query: datetime
    ):
        return self._usage_manager.get_post_count_for_period(
            principal.entity_id, date_to_query, "scheduled"
        )

    def get_file_usage_stats(self, principal: Principal):
        return self._usage_manager.get_file_quota_info(principal.id)

    def get_base_settings(self, principal: Principal):
        return self._settings_accessor.get_settings(principal.user.id)

    def update_base_settings(self, principal: Principal, settings: dict[str, Any]):
        return self._settings_accessor.set_settings(principal.user.id, settings)

    def get_user_flags(self, principal: Principal):
        return self._flag_accessor.get_flags(principal.user.id)

    def set_user_flags(
        self,
        principal: Principal,
        *,
        set_flags: UserFlag | None = None,
        unset_flags: UserFlag | None = None,
    ):
        return self._flag_accessor.set_flags(
            principal.user.id, set_flags=set_flags, unset_flags=unset_flags
        )

    @contextmanager
    def update_user_flags(
        self,
        principal: Principal,
    ):
        with self._flag_accessor.update_user_flags(principal.user.id) as current_flags:
            yield current_flags

    def _get_reddit_session(self, principal: Principal, reddit_account_name: str):
        try:
            session = self._reddit_accessor.get_authorized_session(
                principal.entity_id, reddit_account_name
            )
        except NonExistentConnectionError:
            raise PermissionsError(
                f'Reddit account "{reddit_account_name}" is not linked to PostDaddy'
            )
        except RedditServiceUnavaliableError:
            raise ServiceUnavaliableError("Reddit is unavailable")
        if not session:
            raise PermissionsError(
                f'Reddit account "{reddit_account_name}" must be relinked to PostDaddy'
            )
        return session

    def subscribe_user_to_list(
        self, principal: Principal, email_type: MarketingEmailType
    ):
        self._user_manager.subscribe_user_to_list(principal.user, email_type)

    def unsubscribe_user_from_list(
        self, principal: Principal, email_type: MarketingEmailType
    ):
        self._user_manager.unsubscribe_user_from_list(principal.user, email_type)

    def _get_non_specific_reddit_session(self, principal: Principal):
        try:
            session = self._reddit_accessor.get_non_specific_authorized_session(
                principal.entity_id
            )
        except RedditServiceUnavaliableError:
            raise ServiceUnavaliableError("Reddit is unavailable")
        if not session:
            raise PermissionsError("No accounts are linked and authorized to PostDaddy")
        return session

    def get_subreddit_metadata(
        self,
        principal: Principal,
        subreddit_name: str,
        reddit_account_name: str | None,
    ):
        if reddit_account_name:
            session = self._get_reddit_session(principal, reddit_account_name)
        else:
            session = self._get_non_specific_reddit_session(principal)
            if not session:
                raise PermissionsError(
                    "You must connect at least one Reddit account to do this"
                )
        user_facing_metadata = self._content_validator.provide_metadata(
            subreddit_name, session
        ).copy()
        return user_facing_metadata

    def get_subreddit_link_flair(
        self,
        principal: Principal,
        subreddit_name: str,
        reddit_account_name: str | None,
    ):
        if reddit_account_name:
            session = self._get_reddit_session(principal, reddit_account_name)
        else:
            session = self._get_non_specific_reddit_session(principal)
            if not session:
                raise PermissionsError(
                    "You must connect at least one Reddit account to do this"
                )
        if not session:
            raise PermissionsError(
                f'Reddit account "{reddit_account_name}" has been disconnected from PostDaddy'
            )
        return self._content_validator.provide_flair(session, subreddit_name)

    def resolve_import_filenames_to_file_ids(
        self, principal: Principal, entries: list[CsvCreatePostRequest]
    ):
        # The controller probably isn't the best place to do this, but it'll do for now
        # file_id is actually still a filename at this point, just a design limitation
        all_filenames = [
            entry["content"]["file_id"].lower()
            for entry in entries
            if entry["content"]["file_id"] is not None
        ]
        if not all_filenames:
            return
        all_file_ids = self._content_manager.get_file_ids_from_filenames(
            principal.id, all_filenames
        )

        # In-place modification
        for i in range(len(entries)):
            filename = entries[i]["content"]["file_id"]
            if not filename:
                continue
            matching_file_id = all_file_ids[filename.lower()]
            if matching_file_id is not None:
                entries[i]["content"]["file_id"] = matching_file_id

    @require(Permission.ACCESS_CSV_IMPORT)
    def import_posts(
        self,
        principal: Principal,
        import_id: str,
        filename: str,
        entries: list[CsvCreatePostRequest],
    ):
        self._importer.write_pending_posts(
            principal,
            import_id,
            filename,
            entries,
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_open_import_sessions(
        self,
        principal: Principal,
    ):
        return self._importer.get_all_active_import_sessions(principal)

    def get_open_import_session_count(self, principal: Principal):
        return self._usage_manager.get_open_reddit_import_session_count(principal.id)

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_import_record(self, principal: Principal, import_session_id: str):
        return self._importer.get_import_session(principal, import_session_id)

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_post(
        self, principal: Principal, import_session_id: str, index: int
    ):
        dynamo_post = self._importer.get_pending_post(
            principal, import_session_id, index
        )
        return dynamo_post

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_posts(
        self, principal: Principal, import_session_id: str, target_timezone: str
    ):
        posts = self._importer.get_imported_posts_from_session(
            principal, import_session_id
        )
        return list(
            self._validation_pipeline.validate_csv_posts_for_display(
                principal, posts, import_session_id, target_timezone
            )
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_posts_subset(
        self,
        principal: Principal,
        import_session_id: str,
        indices: list[int],
        target_timezone: str,
    ):
        posts = self._importer.get_pending_posts(principal, import_session_id, indices)
        return list(
            self._validation_pipeline.validate_csv_posts_for_display(
                principal, posts, import_session_id, target_timezone
            )
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def update_imported_post(
        self,
        principal: Principal,
        import_session_id: str,
        index: int,
        post: CreatePostRequest,
    ):
        display_data = self._validation_pipeline.validate_single_post_for_display(
            principal, post
        )
        self._importer.update_post(
            principal,
            import_session_id,
            index,
            post,
        )
        return post, display_data

    @require(Permission.ACCESS_CSV_IMPORT)
    def delete_imported_post(self, principal: Principal, import_id: str, index: int):
        self._importer.mark_post_as_deleted(principal, import_id, index)

    @require(Permission.ACCESS_CSV_IMPORT)
    def restore_imported_post(self, principal: Principal, import_id: str, index: int):
        self._importer.mark_post_as_restored(principal, import_id, index)

    @require(Permission.ACCESS_CSV_IMPORT)
    def delete_open_import_session(self, principal: Principal, import_id: str):
        self._importer.delete_import_session(principal, import_id)
        return import_id

    @require(Permission.SCHEDULE_POSTS)
    def accept_imported_posts(
        self,
        principal: Principal,
        import_id: str,
        target_timezone: str,
        limits_config: LimitsModel,
    ):
        accepted: list[int] = []
        to_schedule: list[
            tuple[CsvCreatePostRequest, ComputedPostRequestInfoForScheduler]
        ] = []

        post_limit = self._get_monthly_post_limit_for_user(principal, limits_config)

        limit_checker = (
            UsageLimitTracker(
                self._usage_manager,
                principal.entity_id,
                post_limit,
            )
            if post_limit is not None
            else None
        )

        errors: dict[int, _ImportPostFailure] = {}
        all_posts = [
            post
            for post in self._importer.get_imported_posts_from_session(
                principal, import_id
            )
            if not post["marked_as_deleted"] and not post["marked_as_scheduled"]
        ]
        validated_posts = self._validation_pipeline.validate_csv_posts(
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
            self._importer.mark_post_as_scheduled(principal, import_id, csv_index)
            accepted.append(csv_index)

        self._post_scheduler.schedule_posts(principal, to_schedule)
        self._importer.update_and_schedule_posts(
            principal,
            import_id,
            [post for post, _info in to_schedule],
        )

        if len(all_posts) == len(to_schedule):
            self._importer.delete_import_session(principal, import_id)

        return accepted, errors

    def _compute_scheduled_date_for_import(
        self, scheduled_date_template: str, target_timezone: str
    ):
        dt = get_datetime_from_iso_string(scheduled_date_template)
        dt = dt.replace(tzinfo=ZoneInfo(target_timezone)).astimezone(ZoneInfo("UTC"))
        return get_iso_time_string(dt)

    @require(Permission.ADMIN)
    def request_delete_all_scheduled_posts(self, principal: Principal):
        try:
            self._content_deleter.schedule_delete_all_scheduled_reddit_posts_event(
                principal.entity_id, principal.context_id
            )
        except EventAlreadyRunningError:
            raise ConflictError("Posts are already being deleted")

    def get_scheduled_post_count_for_account(
        self, principal: Principal, account_name: str
    ):
        return self._account_filter_tracker.get_count_for_category(
            principal, account_name, LifecycleStatus.SCHEDULED
        )

    def get_uploaded_content_data(
        self,
        principal: Principal,
        username: str | None,
        service: ThirdPartyUploadProvider,
        url: str,
        containing_post_id: str,
    ):
        match service:
            case "imgur":
                data = self._imgur_uploader.get_content_data(principal, url)
            case "imgvault":
                imgvault_key = self._imgvault_connections_accessor.get_user_key(
                    principal
                )
                data = self._imgvault_uploader_builder(imgvault_key).get_content_data(
                    principal, url
                )
            case "redgifs":
                access_token = self._get_redgifs_access_token(principal, username)
                data = self._redgifs_uploader_builder(access_token).get_content_data(
                    principal, url
                )

        if data is None:
            return None

        if data["deleted"]:
            self._post_scheduler.mark_upload_as_deleted(principal, containing_post_id)

        return data

    def delete_uploaded_content(
        self,
        principal: Principal,
        username: str | None,
        service: ThirdPartyUploadProvider,
        url: str,
        containing_post_id: str,
    ):
        match service:
            case "imgur":
                self._imgur_uploader.delete_content(principal, url)
            case "imgvault":
                imgvault_key = self._imgvault_connections_accessor.get_user_key(
                    principal
                )
                self._imgvault_uploader_builder(imgvault_key).delete_content(
                    principal, url
                )
            case "redgifs":
                access_token = self._get_redgifs_access_token(principal, username)
                self._redgifs_uploader_builder(access_token).delete_content(
                    principal, url
                )

        self._post_scheduler.mark_upload_as_deleted(principal, containing_post_id)

    def _get_redgifs_access_token(self, principal: Principal, username: str | None):
        if username is None:
            raise PermissionsError("Not authorized")
        try:
            return self._redgifs_connections_accessor.get_access_token_for_account(
                principal, username
            )
        except redgifs_authorizer.AuthorizationNotFoundError:
            raise PermissionsError(
                f"RedGIFs user {username} is not authorized with PostDaddy"
            )
        except redgifs_authorizer.AuthorizationExpiredError:
            raise PermissionsError(
                f"RedGIFs user {username} has an expired authorization, please reconnect the account"
            )

    def get_account_filters(
        self, principal: Principal, category: LifecycleStatus | None
    ):
        if category:
            return self._account_filter_tracker.get_categories_for_lifecycle_status(
                principal, category
            )
        return self._account_filter_tracker.get_categories(principal)

    def get_recent_subreddit_filter_autocompletions(
        self, principal: Principal, *, status: LifecycleStatus | None, limit: int | None
    ):
        if status:
            return self._subreddit_filter_tracker.get_recents_for_lifecycle_status(
                principal, status
            )
        return self._subreddit_filter_tracker.get_recents(principal)

    def get_subreddit_filter_autocompletions(
        self,
        principal: Principal,
        query: str,
        *,
        status: LifecycleStatus | None,
        limit: int | None = None,
    ):
        if status:
            return self._subreddit_filter_tracker.get_categories_for_lifecycle_status(
                principal, status, query=query, limit=limit
            )
        return self._subreddit_filter_tracker.get_categories(
            principal, query=query, limit=limit
        )

    def get_subreddit_data_for_user(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.get_user_info_for_subreddit(
            principal, subreddit_name
        )

    def favorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.favorite_subreddit(principal, subreddit_name)

    def unfavorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.unfavorite_subreddit(principal, subreddit_name)

    @require(Permission.UPLOAD_CONTENT)
    def get_signed_upload_url_params(
        self, principal: Principal, limits_config: LimitsModel
    ):
        subscription = self.subscription(principal)
        storage_bytes = self.get_subscription_limits(
            principal, subscription, limits_config
        )["storage_bytes"]
        if (
            storage_bytes
            and self.get_file_usage_stats(principal)["size"] >= storage_bytes
        ):
            return None
        return self._uc_authorizer.get_signed_upload_parameters(principal)

    def get_all_files(
        self,
        principal: Principal,
        *,
        sort_by: FileSortBy,
        ascending: bool,
        tag: str | None,
        content_type: ContentType | None,
        content_classification: ContentClassification | None,
        subreddit_filter: RedditPostDestinationFilter | None,
    ) -> _FilesCursor:
        filters: ContentFilters = {}
        if tag:
            filters["tags"] = [tag]
        if content_type:
            filters["types"] = [content_type]
        if content_classification:
            filters["classifications"] = [content_classification]

        if subreddit_filter:
            filter_function = functools.partial(
                self._reddit_metadata_manager.make_destination_filter, subreddit_filter
            )
        else:
            filter_function = None

        subreddit_metadata_key = (
            f"reddit_destination_{subreddit_filter['subreddit'].lower()}"
            if subreddit_filter and subreddit_filter["subreddit"] is not None
            else "reddit_destination"
        )

        files_data = self._content_manager.get_files(
            principal.id,
            sort_by,
            ascending,
            filters,
            {subreddit_metadata_key: filter_function} if filter_function else None,
        )

        cursor = {"query": files_data["next_args"], "sr": subreddit_filter}

        return {
            "files": files_data["files"],
            "cursor": self._cursor_manager.encrypt_cursor(cursor)
            if files_data["next_args"] is not None
            else None,
        }

    def get_all_files_subsequent(
        self, principal: Principal, cursor: str
    ) -> _FilesCursor:
        decrypted_cursor = self._cursor_manager.decrypt_cursor(
            cursor, _InnerFilesCursor
        )

        files_data = self._content_manager.get_files_subsequent(
            principal.id, decrypted_cursor["query"], metadata_filters=None
        )

        next_cursor = {"query": files_data["next_args"], "sr": decrypted_cursor["sr"]}

        return {
            "files": files_data["files"],
            "cursor": self._cursor_manager.encrypt_cursor(next_cursor)
            if files_data["next_args"] is not None
            else None,
        }

    def get_single_file(self, principal: Principal, file_id: str):
        return self._content_manager.get_file_info(principal.id, file_id)

    def get_all_content_tags(self, principal: Principal):
        return self._tag_manager.get_tags_list(principal.id)

    @require(Permission.EDIT_CONTENT)
    def update_content_filename(
        self, principal: Principal, file_id: str, new_filename: str
    ):
        try:
            return self._content_manager.update_filename(
                principal.id, file_id, new_filename
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")
        except FilenameInUseError as e:
            raise ConflictError(f'The name "{e.filename}" is in use by another file.')

    def add_tag_to_file(
        self,
        principal: Principal,
        file_id: str,
        tag_to_add: str,
    ):
        try:
            return self._content_manager.add_tag_to_file(
                principal.id, file_id, tag_to_add
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")
        except InvalidTagValueError as e:
            raise InvalidInputError(f'Tag "{e.tag_value}" is not valid')
        except TagLimitExceededError as e:
            raise InvalidInputError(
                f"Cannot assign more than {e.limit} tags per account"
            )
        except TooManyTagsError as e:
            raise InvalidInputError(f"Cannot assign more than {e.limit} tags per file")

    def delete_tag_from_file(
        self,
        principal: Principal,
        file_id: str,
        tag_to_delete: str,
    ):
        try:
            return self._content_manager.delete_tag_from_file(
                principal.id, file_id, tag_to_delete
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    @require(Permission.EDIT_CONTENT)
    def update_content_comment(
        self, principal: Principal, file_id: str, new_comment: str
    ):
        try:
            return self._content_manager.update_file(
                principal.id, file_id, {"comment": new_comment}
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    @require(Permission.EDIT_CONTENT)
    def update_content_classification(
        self,
        principal: Principal,
        file_id: str,
        new_classification: ContentClassification,
    ):
        try:
            return self._content_manager.update_file(
                principal.id, file_id, {"classification": new_classification}
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    @require(Permission.DELETE_CONTENT)
    def delete_content_files(self, principal: Principal, file_ids: list[str]):
        return self._content_manager.delete_files(principal.id, file_ids)

    @require(Permission.DELETE_CONTENT)
    def check_content_files_for_dependencies(
        self, principal: Principal, file_ids: list[str]
    ):
        return self._content_manager.get_post_dependency_counts(principal.id, file_ids)

    def get_file_upload_status_codes(self, principal: Principal, file_ids: list[str]):
        return self._content_manager.get_upload_status_codes(principal.id, file_ids)

    def update_user_name(self, principal: Principal, name: str):
        self._user_manager.update_name(
            principal.user, name.strip(), principal.auth_token
        )

    def request_update_email_address(
        self,
        user: User,
        new_email: str,
    ):
        return self._email_updater.update_email_address(
            user,
            new_email,
            user.email,
            user.email_verified,
        )

    def resend_confirm_email_update_email(self, user: User):
        if not user.email_verified:
            self._email_updater.resend_confirm_email_message(user.id, user.email)

    def confirm_update_email_address(self, user: User, confirmation_id: str):
        return self._email_updater.confirm_change_record(
            user,
            confirmation_id,
            user.email_verified,
        )

    def update_user_password(
        self, principal: Principal, previous_password: str, new_password: str
    ):
        return self._user_manager.update_password(
            principal.auth_token, previous_password, new_password
        )

    def get_memberships_and_invites(
        self, principal: Principal, override_id: str | None
    ):
        all_associations = self._team_manager.get_memberships_and_invites_for_user(
            override_id if override_id else principal.user.id
        )
        memberships = all_associations["teams"]
        invites = all_associations["invites"]
        return {
            "memberships": [
                {
                    "name": membership.team_name,
                    "id": membership.team_id,
                    "description": membership.team_description,
                    "role": membership.user_role,
                    "contexts": [
                        {"name": context.context_name, "id": context.context_id}
                        for context in membership.contexts
                    ],
                }
                for membership in memberships
            ],
            "invites": [
                {
                    "name": invite.requesting_team_name,
                    "id": invite.requesting_team_id,
                    "requestor_name": invite.requestor_name,
                    "requestor_email": invite.requestor_email,
                    "date_invited": invite.date_invited,
                }
                for invite in invites
            ],
        }

    def link_reddit_and_redgifs_account(
        self, principal: Principal, reddit_username: str, redgifs_username: str
    ):
        try:
            reddit_settings = self._reddit_accessor.get_account_settings(
                principal.entity_id, reddit_username
            )
        except NonExistentConnectionError as e:
            raise ResourceNotFoundError(e.message)

        try:
            redgifs_account = self._redgifs_connections_accessor.get_info_for_account(
                principal, redgifs_username
            )
        except redgifs_authorizer.AuthorizationNotFoundError as e:
            raise ResourceNotFoundError(e.message)

        if reddit_settings["redgifs_account"] is not None:
            self._redgifs_connections_accessor.disconnect_reddit_account(
                principal, redgifs_account["username"], reddit_settings["username"]
            )

        self._reddit_accessor.set_linked_redgifs_account(
            principal.entity_id,
            reddit_settings["username"],
            redgifs_account["username"],
        )
        self._redgifs_connections_accessor.connect_reddit_account(
            principal, redgifs_account["username"], reddit_settings["username"]
        )

        return redgifs_account["username"]

    def unlink_reddit_and_redgifs_account(
        self, principal: Principal, reddit_username: str
    ):
        try:
            reddit_settings = self._reddit_accessor.get_account_settings(
                principal.entity_id, reddit_username
            )
        except NonExistentConnectionError as e:
            raise ResourceNotFoundError(e.message)

        if reddit_settings["redgifs_account"] is None:
            return

        try:
            redgifs_account = self._redgifs_connections_accessor.get_info_for_account(
                principal, reddit_settings["redgifs_account"]
            )
        except redgifs_authorizer.AuthorizationNotFoundError:
            return

        self._reddit_accessor.clear_linked_redgifs_account(
            principal.entity_id, reddit_settings["username"]
        )

        self._redgifs_connections_accessor.disconnect_reddit_account(
            principal, redgifs_account["username"], reddit_settings["username"]
        )

    def _unlink_reddit_account_from_redgifs(
        self, principal: Principal, reddit_username: str
    ):
        try:
            reddit_settings = self._reddit_accessor.get_account_settings(
                principal.entity_id, reddit_username
            )
        except NonExistentConnectionError:
            return

        # This could also ensure that the case-sensitive RedGIFs account username is currently set as the "redgifs_account" field
        # but that shouldn't happen unless the linked account set is out of sync...
        if reddit_settings["redgifs_account"] is None:
            return

        self._reddit_accessor.clear_linked_redgifs_account(
            principal.entity_id, reddit_settings["username"]
        )


class UserController(Controller):
    def can_access_reddit_account(self, principal: Principal, account_name: str):
        try:
            self._reddit_accessor.get_account_info(principal.user.id, account_name)
        except NonExistentConnectionError:
            return False
        else:
            return True

    def _can_create_team(self):
        return True

    def create_team(self, principal: Principal, name: str, description: str):
        # Should this logic (checking subscriptions) be one level up? (yes)
        if not self._can_create_team():
            raise LimitError("User cannot create a new team", False)
        return self._team_manager.create_new_team(
            principal.user.id, TeamMetadata(name, description)
        )

    def update_team(
        self,
        principal: Principal,
        team_id: str,
        name: str | None,
        description: str | None,
    ):
        self._team_manager.update_team_metadata(
            principal.user.id, team_id, name, description
        )

    def get_users_in_team(self, principal: Principal, team_id: str):
        records = self._team_manager.get_team_users(team_id, principal.user.id)
        return [
            {
                "name": record.name if not record.pending else "",
                "email": record.email,
                "image": get_gravitar(record.email) if not record.pending else "",
                "confirmed": not record.pending,
                "role": record.role,
                "id": record.id,
            }
            for record in records
        ]

    def delete_team(self, principal: Principal, team_id: str):
        return self._team_manager.delete_team(principal.user.id, team_id)

    def invite_users_to_team(
        self,
        principal: Principal,
        email_addresses: list[str],
        team_id: str,
        contexts: list[str],
    ):
        return self._team_manager.invite_users_to_team(
            principal.entity_id, email_addresses, team_id, contexts, principal.user.id
        )

    def delete_users_from_team(
        self, principal: Principal, emails: list[str], team_id: str
    ):
        return self._team_manager.delete_users_from_team(
            emails, team_id, principal.user.id
        )

    def promote_user_to_admin(
        self, principal: Principal, team_id: str, promotee_user_id: str
    ):
        return self._team_manager.promote_user_to_admin(
            team_id=team_id, promoter_id=principal.user.id, promotee_id=promotee_user_id
        )

    def demote_user_to_member(
        self, principal: Principal, team_id: str, demotee_user_id: str
    ):
        return self._team_manager.demote_user_to_member(
            team_id=team_id, demoter_id=principal.user.id, demotee_id=demotee_user_id
        )

    def accept_team_invite(self, principal: Principal, team_id: str):
        self._team_manager.accept_invite(principal.user.id, team_id)

    def deny_team_invite(self, principal: Principal, team_id: str):
        self._team_manager.deny_invite(principal.user.id, team_id)

    def leave_team(self, principal: Principal, team_id: str):
        self._team_manager.leave_team(principal.user.id, team_id)


class TeamController(Controller):
    def can_access_reddit_account(self, principal: Principal, account_name: str):
        # TODO (PD-10): Check that user has access to context and that reddit account is within the context
        return True

    # TODO (PD-10): Enable permissions to only let users delete/edit posts they've created.
