from collections.abc import Callable, Mapping
from datetime import datetime
import logging
from typing import Final, Literal
from zoneinfo import ZoneInfo

from api.validate import LimitChecker, RedditValidationPipeline
from api.warnings_pipeline import BulkPost, PostWarningsPipeline
from shared.analytics import AnalyticsManager
from shared.aws.dynamo import QueryOpArgs
from shared.config import LimitsConfig
from shared.content.filesystem import ContentFilesystem
from shared.date import (
    DateRange as AnalyticsDateRange,
    get_datetime_from_iso_string,
    get_iso_time_string,
)
from shared.deletion import ContentDeleter, EventAlreadyRunningError
from shared.error import (
    ConflictError,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
    ServiceUnavaliableError,
)
from shared.event_manager import EventManager
from shared.importer import RedditPostImporter
from shared.pagination import CursorManager
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.reddit.authorization import (
    InitiateConnectionError,
    NonExistentConnectionError,
    RedditAuthorizationResponse,
    RedditConnectionsAccessor,
    RedditServiceUnavaliableError,
)
from shared.reddit.client import RedditSecret
from shared.reddit.file_metadata import RedditMetadataManager
from shared.reddit.filter_tracker import CategoryFilterTracker
from shared.reddit.high_level_scheduler import AllPostsResult, RedditHighLevelScheduler
from shared.reddit.post_model import (
    CreateRedditPostRequest,
    CsvCreateRedditPostRequest,
    RedditThirdPartyUploadProvider,
)
from shared.reddit.scheduler import RedditScheduler
from shared.reddit.subreddits import SubredditManager
from shared.reddit.validator import RedditContentValidator
from shared.scheduling.scheduler import PostScheduler
from shared.subscription import Subscription, SubscriptionManager
from shared.teams import Permission, require
from shared.thirdparty.imgvault import authorizer as imgvault_authorizer
from shared.thirdparty.imgvault.api import ImgvaultKey
from shared.thirdparty.imgvault.uploader import DeletionInfo
from shared.thirdparty.redgifs import authorizer as redgifs_authorizer
from shared.tiktok import authorizer as tiktok_authorizer
from shared.types import SimpleDateRange
from shared.uploads import UploadHandler
from shared.usage import UsageManager

logger: Final = logging.getLogger(__name__)


class Controller:
    def __init__(
        self,
        *,
        reddit_connections_accessor: RedditConnectionsAccessor,
        subscription_manager: SubscriptionManager,
        post_scheduler: PostScheduler,
        usage_manager: UsageManager,
        importer: RedditPostImporter,
        reddit_secret: RedditSecret,
        event_manager: EventManager,
        analytics_manager: AnalyticsManager,
        subreddit_manager: SubredditManager,
        content_manager: ContentFilesystem,
        reddit_metadata_manager: RedditMetadataManager,
        content_validator: RedditContentValidator,
        validation_pipeline: RedditValidationPipeline,
        account_filter_tracker: CategoryFilterTracker,
        subreddit_filter_tracker: CategoryFilterTracker,
        redgifs_connections_accessor: redgifs_authorizer.RedgifsConnectionsAccessor,
        tiktok_connections_accessor: tiktok_authorizer.TikTokConnectionsAccessor,
        imgur_uploader: UploadHandler[None, str],
        redgifs_uploader_builder: Callable[[str], UploadHandler[str, str]],
        imgvault_connections_accessor: imgvault_authorizer.ImgvaultConnectionsAccessor,
        imgvault_uploader_builder: Callable[
            [ImgvaultKey], UploadHandler[ImgvaultKey, DeletionInfo]
        ],
        cursor_manager: CursorManager,
        content_deleter: ContentDeleter,
    ):
        reddit_scheduler = RedditScheduler(post_scheduler)
        self._reddit_connections_accessor = reddit_connections_accessor
        self._subscription_manager = subscription_manager
        self._usage_manager = usage_manager
        self._reddit_secret = reddit_secret
        self._event_manager = event_manager
        self._analytics_manager = analytics_manager
        self._subreddit_manager = subreddit_manager
        self._content_manager = content_manager
        self._content_validator = content_validator
        self._account_filter_tracker = account_filter_tracker
        self._subreddit_filter_tracker = subreddit_filter_tracker
        self._redgifs_connections_accessor = redgifs_connections_accessor
        self._tiktok_connections_accessor = tiktok_connections_accessor
        self._imgur_uploader = imgur_uploader
        self._imgvault_connections_accessor = imgvault_connections_accessor
        self._redgifs_uploader_builder = redgifs_uploader_builder
        self._imgvault_uploader_builder = imgvault_uploader_builder
        self._cursor_manager = cursor_manager
        self._content_deleter = content_deleter
        self._reddit_scheduler = RedditHighLevelScheduler(
            reddit_scheduler,
            validation_pipeline,
            importer,
            LimitChecker(usage_manager),
            cursor_manager,
            PostWarningsPipeline(
                content_filesystem=content_manager,
                reddit_connections_accessor=self._reddit_connections_accessor,
                reddit_post_scheduler=reddit_scheduler,
                reddit_metadata_manager=reddit_metadata_manager,
                reddit_validator=content_validator,
            ),
            subscription_manager,
            content_manager,
        )
        self._base_post_scheduler = post_scheduler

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
    ):
        return self._subscription_manager.get_limits(
            subscription, email_verified=principal.user.email_verified
        )

    @require(Permission.SCHEDULE_POSTS)
    def schedule_standalone_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        *,
        use_guardrails: bool = True,
        bypass_warnings: bool = False,
    ):
        return self._reddit_scheduler.schedule_standalone_post(
            principal,
            post_request,
            self.get_subscription_limits,
            use_guardrails=use_guardrails,
            bypass_warnings=bypass_warnings,
        )

    def schedule_draft_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
    ):
        return self._reddit_scheduler.create_draft_post(
            principal,
            post_request,
        )

    @require(Permission.EDIT_POSTS)
    def edit_standalone_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        existing_post_id: str,
        *,
        use_guardrails: bool = True,
        bypass_warnings: bool = False,
    ):
        return self._reddit_scheduler.edit_standalone_post(
            principal,
            post_request,
            existing_post_id,
            self.get_subscription_limits,
            use_guardrails=use_guardrails,
            bypass_warnings=bypass_warnings,
        )

    def edit_draft_post(
        self,
        principal: Principal,
        post_request: CreateRedditPostRequest,
        existing_post_id: str,
    ):
        return self._reddit_scheduler.edit_draft_post(
            principal,
            post_request,
            existing_post_id,
        )

    @require(Permission.DELETE_POSTS)
    def delete_scheduled_post(self, principal: Principal, post_id: str):
        self._reddit_scheduler.delete_post(principal, post_id)

    def get_standalone_post(self, principal: Principal, post_id: str):
        return self._reddit_scheduler.get_post(principal, post_id)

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
    ):
        return self._reddit_scheduler.get_all_posts(
            principal,
            status,
            accounts,
            subreddits,
            file_id,
            limit,
            order,
            date_range,
            no_page=no_page,
        )

    def get_all_posts_subsequent(
        self, principal: Principal, cursor: str
    ) -> AllPostsResult:
        args = self._cursor_manager.decrypt_cursor(cursor, QueryOpArgs)
        posts = self._base_post_scheduler.get_posts_subsequent_page(principal, args)

        return {
            "posts": posts["posts"],
            "cursor": (
                self._cursor_manager.encrypt_cursor(posts["next_args"])
                if posts["next_args"] is not None
                else None
            ),
        }

    def get_failed_post_count(self, principal: Principal):
        return self._base_post_scheduler.get_failure_count(principal)

    def get_post_analytics(
        self,
        principal: Principal,
        *,
        target_timezone: str,
        start_date: datetime,
        end_date: datetime,
        accounts: list[str] | None,
        subreddits: list[str] | None,
        include_deleted: bool,
    ):
        date_range = AnalyticsDateRange(start_date, end_date)
        return self._analytics_manager.get_all_analytics_aggregated_by_day(
            principal,
            ZoneInfo(target_timezone),
            date_range,
            accounts=accounts,
            subreddits=subreddits,
            include_deleted=False,
        )

    def can_link_new_social_account(
        self,
        principal: Principal,
        limits_config: LimitsConfig,
        service_name: Literal["reddit", "redgifs", "tiktok"],
    ):
        subscription = self.subscription(principal)
        account_limit = self.get_subscription_limits(principal, subscription)[
            "reddit_accounts"
        ]
        if not account_limit:
            return True
        return (
            self._usage_manager.get_social_account_count(
                principal.entity_id, service_name
            )
            < account_limit
        )

    @require(Permission.ADD_REDDIT_ACCOUNTS)
    def initiate_connect_reddit_account(self, principal: Principal):
        try:
            url = self._reddit_connections_accessor.initiate_account_connection(
                principal
            )
        except InitiateConnectionError:
            error_message = "Error initiating Reddit account connection"
            raise PreconditionError(error_message)
        return url

    def initiate_connect_service_reddit_account(self, account_identifier: str):
        try:
            url = self._reddit_connections_accessor.initiate_service_connection(
                account_identifier
            )
        except InitiateConnectionError:
            error_message = "Error initiating Reddit account connection"
            raise PreconditionError(error_message)
        return url

    @require(Permission.ADD_REDDIT_ACCOUNTS)
    def connect_reddit_account(
        self,
        principal: Principal,
        authorization_response: RedditAuthorizationResponse,
        limits_config: LimitsConfig,
        blacklist: frozenset[str],
    ):
        relink_only = not self.can_link_new_social_account(
            principal, limits_config, "reddit"
        )
        return self._reddit_connections_accessor.create_connection(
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
        return self._reddit_connections_accessor.create_service_connection(
            account_identifier, authorization_response
        )

    def get_connected_reddit_accounts(self, principal: Principal):
        return self._reddit_connections_accessor.get_accounts(principal.entity_id)

    def get_service_reddit_account_names(self, names: list[str]):
        return {
            name: self._reddit_connections_accessor.get_service_account_name(name)
            for name in names
        }

    def get_reddit_account_settings(self, principal: Principal, username: str):
        try:
            return self._reddit_connections_accessor.get_account_settings(
                principal.entity_id, username
            )
        except NonExistentConnectionError:
            error_message = "Reddit account connection not found"
            raise ResourceNotFoundError(error_message)

    def get_redgifs_account_settings(self, principal: Principal, username: str):
        try:
            return self._redgifs_connections_accessor.get_settings_for_account(
                principal, username
            )
        except redgifs_authorizer.AuthorizationNotFoundError:
            error_message = "RedGIFs account connection not found"
            raise ResourceNotFoundError(error_message)

    @require(Permission.DELETE_REDDIT_ACCOUNTS)
    def delete_reddit_account_connection(
        self, principal: Principal, account_username: str
    ):
        self.unlink_reddit_and_redgifs_account(principal, account_username)
        return self._reddit_connections_accessor.delete_connection(
            principal.entity_id, account_username
        )

    def delete_service_reddit_account_connection(self, account_identifier: str):
        self._reddit_connections_accessor.delete_service_connection(account_identifier)

    def initiate_connect_redgifs_account(self, principal: Principal):
        try:
            url = self._redgifs_connections_accessor.initiate_account_connection(
                principal
            )
        except InitiateConnectionError:
            error_message = "Error initiating RedGIFs account connection"
            raise PreconditionError(error_message)
        return url

    def connect_redgifs_account(
        self, response: Mapping[str, str], limits_config: LimitsConfig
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

    def initiate_connect_tiktok_account(self, principal: Principal):
        try:
            url = self._tiktok_connections_accessor.initiate_account_connection(
                principal
            )
        except Exception:
            error_message = "Error initiating TikTok account connection"
            raise PreconditionError(error_message)
        return url

    def connect_tiktok_account(
        self, response: Mapping[str, str], limits_config: LimitsConfig
    ):
        (
            principal,
            authorization,
        ) = self._tiktok_connections_accessor.build_authorization(response)
        relink_only = not self.can_link_new_social_account(
            principal, limits_config, "tiktok"
        )
        return self._tiktok_connections_accessor.complete_connection(
            principal, authorization, relink_only=relink_only
        )

    def get_connected_tiktok_accounts(self, principal: Principal):
        return self._tiktok_connections_accessor.get_connected_accounts(principal)

    def delete_tiktok_account_connection(self, principal: Principal, open_id: str):
        return self._tiktok_connections_accessor.delete_connection(principal, open_id)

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

    def _get_reddit_session(self, principal: Principal, reddit_account_name: str):
        try:
            session = self._reddit_connections_accessor.get_authorized_session(
                principal.entity_id, reddit_account_name
            )
        except NonExistentConnectionError:
            error_message = (
                f'Reddit account "{reddit_account_name}" is not linked to PostDaddy'
            )
            raise PermissionsError(error_message)
        except RedditServiceUnavaliableError:
            error_message = "Reddit is unavailable"
            raise ServiceUnavaliableError(error_message)
        if not session:
            error_message = (
                f'Reddit account "{reddit_account_name}" must be relinked to PostDaddy'
            )
            raise PermissionsError(error_message)
        return session

    def _get_non_specific_reddit_session(self, principal: Principal):
        try:
            session = (
                self._reddit_connections_accessor.get_non_specific_authorized_session(
                    principal.entity_id
                )
            )
        except RedditServiceUnavaliableError:
            error_message = "Reddit is unavailable"
            raise ServiceUnavaliableError(error_message)
        if not session:
            error_message = "No accounts are linked and authorized to PostDaddy"
            raise PermissionsError(error_message)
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
                error_message = (
                    "You must connect at least one Reddit account to do this"
                )
                raise PermissionsError(error_message)
        return self._content_validator.provide_metadata(subreddit_name, session).copy()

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
                error_message = (
                    "You must connect at least one Reddit account to do this"
                )
                raise PermissionsError(error_message)
        if not session:
            error_message = f'Reddit account "{reddit_account_name}" has been disconnected from PostDaddy'
            raise PermissionsError(error_message)
        return self._content_validator.provide_flair(session, subreddit_name)

    @require(Permission.ACCESS_CSV_IMPORT)
    def import_posts(
        self,
        principal: Principal,
        import_id: str,
        csv_filename: str,
        entries: list[CsvCreateRedditPostRequest],
    ):
        self._reddit_scheduler.import_posts(
            principal,
            import_id,
            csv_filename,
            entries,
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_open_import_sessions(
        self,
        principal: Principal,
    ):
        return self._reddit_scheduler.get_open_import_sessions(principal)

    def get_open_import_session_count(self, principal: Principal):
        return self._usage_manager.get_open_reddit_import_session_count(principal.id)

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_import_record(self, principal: Principal, import_session_id: str):
        return self._reddit_scheduler.get_import_record(principal, import_session_id)

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_post(
        self, principal: Principal, import_session_id: str, index: int
    ):
        return self._reddit_scheduler.get_imported_post(
            principal, import_session_id, index
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_posts(
        self, principal: Principal, import_session_id: str, target_timezone: str
    ):
        return self._reddit_scheduler.get_imported_posts(
            principal, import_session_id, target_timezone
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def get_imported_posts_subset(
        self,
        principal: Principal,
        import_session_id: str,
        indices: list[int],
        target_timezone: str,
    ):
        return self._reddit_scheduler.get_imported_posts_subset(
            principal, import_session_id, indices, target_timezone
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def update_imported_post(
        self,
        principal: Principal,
        import_session_id: str,
        index: int,
        post: CreateRedditPostRequest,
    ):
        return self._reddit_scheduler.update_imported_post(
            principal, import_session_id, index, post
        )

    @require(Permission.ACCESS_CSV_IMPORT)
    def delete_imported_post(self, principal: Principal, import_id: str, index: int):
        self._reddit_scheduler.delete_imported_post(principal, import_id, index)

    @require(Permission.ACCESS_CSV_IMPORT)
    def restore_imported_post(self, principal: Principal, import_id: str, index: int):
        self._reddit_scheduler.restore_imported_post(principal, import_id, index)

    @require(Permission.ACCESS_CSV_IMPORT)
    def delete_open_import_session(self, principal: Principal, import_id: str):
        self._reddit_scheduler.delete_open_import_session(principal, import_id)
        return import_id

    @require(Permission.SCHEDULE_POSTS)
    def accept_imported_posts(
        self,
        principal: Principal,
        import_id: str,
        target_timezone: str,
        limits_config: LimitsConfig,
    ):
        return self._reddit_scheduler.accept_imported_posts(
            principal,
            import_id,
            target_timezone,
            self.get_subscription_limits,
        )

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
            error_message = "Posts are already being deleted"
            raise ConflictError(error_message)

    def get_scheduled_post_count_for_reddit_account(
        self, principal: Principal, account_name: str
    ):
        return self._account_filter_tracker.get_count_for_category(
            principal, account_name, LifecycleStatus.SCHEDULED
        )

    def get_uploaded_content_data(
        self,
        principal: Principal,
        username: str | None,
        service: RedditThirdPartyUploadProvider,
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
            self._reddit_scheduler.mark_upload_as_deleted(principal, containing_post_id)

        return data

    def delete_uploaded_content(
        self,
        principal: Principal,
        username: str | None,
        service: RedditThirdPartyUploadProvider,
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

        self._reddit_scheduler.mark_upload_as_deleted(principal, containing_post_id)

    def _get_redgifs_access_token(self, principal: Principal, username: str | None):
        if username is None:
            error_message = "Not authorized"
            raise PermissionsError(error_message)
        try:
            return self._redgifs_connections_accessor.get_access_token_for_account(
                principal, username
            )
        except redgifs_authorizer.AuthorizationNotFoundError:
            error_message = f"RedGIFs user {username} is not authorized with PostDaddy"
            raise PermissionsError(error_message)
        except redgifs_authorizer.AuthorizationExpiredError:
            error_message = f"RedGIFs user {username} has an expired authorization, please reconnect the account"
            raise PermissionsError(error_message)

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

    def link_reddit_and_redgifs_account(
        self, principal: Principal, reddit_username: str, redgifs_username: str
    ):
        try:
            reddit_settings = self._reddit_connections_accessor.get_account_settings(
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

        self._reddit_connections_accessor.set_linked_redgifs_account(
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
            reddit_settings = self._reddit_connections_accessor.get_account_settings(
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

        self._reddit_connections_accessor.clear_linked_redgifs_account(
            principal.entity_id, reddit_settings["username"]
        )

        self._redgifs_connections_accessor.disconnect_reddit_account(
            principal, redgifs_account["username"], reddit_settings["username"]
        )

    def _unlink_reddit_account_from_redgifs(
        self, principal: Principal, reddit_username: str
    ):
        try:
            reddit_settings = self._reddit_connections_accessor.get_account_settings(
                principal.entity_id, reddit_username
            )
        except NonExistentConnectionError:
            return

        # This could also ensure that the case-sensitive RedGIFs account username is currently set as the "redgifs_account" field
        # but that shouldn't happen unless the linked account set is out of sync...
        if reddit_settings["redgifs_account"] is None:
            return

        self._reddit_connections_accessor.clear_linked_redgifs_account(
            principal.entity_id, reddit_settings["username"]
        )

    def get_reddit_post_warnings_for_single_post(
        self,
        principal: Principal,
        *,
        subreddit: str,
        account: str | None,
        scheduled_date: str | None,
        file_id: str | None,
        existing_user_visible_post_id: str | None,
    ):
        session = self._get_session_for_warnings(principal, account)
        return self._reddit_scheduler.get_post_warnings(
            principal,
            session=session,
            subreddit=subreddit,
            account=account,
            scheduled_date=scheduled_date,
            file_id=file_id,
            user_visible_existing_post_id=existing_user_visible_post_id,
        )

    def get_reddit_post_warnings_for_bulk_posts(
        self,
        principal: Principal,
        *,
        account: str | None,
        file_id: str | None,
        posts: list[BulkPost],
    ):
        session = self._get_session_for_warnings(principal, account)
        return self._reddit_scheduler.get_bulk_post_warnings(
            principal,
            session=session,
            account=account,
            file_id=file_id,
            posts=posts,
        )

    def _get_session_for_warnings(self, principal: Principal, account: str | None):
        if account:
            session = self._get_reddit_session(principal, account)
        else:
            session = self._get_non_specific_reddit_session(principal)
            if not session:
                error_message = (
                    "You must connect at least one Reddit account to do this"
                )
                raise PermissionsError(error_message)
        return session
