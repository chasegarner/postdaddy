import abc
from datetime import datetime
from http import HTTPStatus
import logging
from typing import Any, cast, Generator, Literal, Optional, Union
from zoneinfo import ZoneInfo

import requests

from shared.analytics import AnalyticsManager, DateRange as AnalyticsDateRange
from shared.content.filesystem import (
    ContentFilesystem,
    FileDoesNotExistError,
    FileSortBy,
)
from shared.content.tags import TagManager
from shared.content.uc import UcAuthorizer
from shared.deletion import run_delete_all_scheduled_posts_event
from shared.email import EmailUpdater
from shared.error import (
    LimitError,
    PermissionsError,
    ResourceNotFoundError,
    ValidationError,
)
from shared.event_manager import EventManager
from shared.importer import RedditPostImporter
from shared.post_model import (
    CreatePostRequest,
    CsvCreatePostRequest,
    CsvCreatePostRequestDisplayData,
    CsvValidatedPostStub,
)
from shared.principal import Principal
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    RedditSecret,
    RefreshToken,
)
from shared.reddit.file_metadata import RedditMetadataManager
from shared.reddit.flair import get_flair_for_subreddit
from shared.reddit.validator import ContentValidator

# TODO: controller has no business importing from the routing library
from shared.routing import (
    ErrorResponse,
)
from shared.scheduler import PostScheduler
from shared.settings import SettingsAccessor
from shared.subreddits import SubredditManager
from shared.subscription import (
    SubscriptionManager,
)
from shared.teams import TeamManager, TeamMetadata
from shared.types import DateRange
from shared.usage import UsageManager
from shared.user import User, UserPool
from shared.util import (
    get_datetime_from_iso_string,
    get_gravitar,
    get_iso_time_string,
    is_in_future_with_minute_offset_iso_as_local,
)


logger = logging.getLogger(__name__)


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
        user_pool: UserPool,
        uc_authorizer: UcAuthorizer,
        content_manager: ContentFilesystem,
        tag_manager: TagManager,
        content_validator: ContentValidator,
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
        self._user_pool = user_pool
        self._uc_authorizer = uc_authorizer
        self._content_manager = content_manager
        self._tag_manager = tag_manager
        self._content_validator = content_validator

    # @functools.cached_property
    def subscription(self, principal: Principal):
        return self._subscription_manager.get_subscription_or_default(
            principal.entity_id
        )

    def schedule_standalone_post(
        self, principal: Principal, post_request: CreatePostRequest
    ):
        # TODO: Generate a list of warnings if "ignore_warnings" is False. Cancel and
        # return the warnings if any exist.
        self._validate_single_post(principal, post_request)
        if self.can_schedule_post(principal, post_request["scheduled_date"]):
            full_post = self._post_scheduler.schedule_posts(principal, [post_request])
        else:
            subscription_expired = not self.subscription(
                principal
            ).is_free_subscription()
            raise LimitError(
                "Cannot schedule a post. Subscription is not active."
                if subscription_expired
                else "Post limit exceeded. You must upgrade your account to increase your post limit.",
                caused_by_expiry=subscription_expired,
            )
        return full_post

    def _validate_single_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
    ):
        token_data = self._get_reddit_refresh_token(principal, post_request["account"])
        post_errors = self._content_validator.validate_post(
            post_request, self._reddit_secret, token_data
        )

        if post_errors.errors:
            raise ValidationError(post_errors.errors)

        # TODO: This is some C-style parameter return shit, no good
        # Get the correct capitalization for the subreddit name
        post_request["content"]["subreddit"] = post_errors.subreddit_name

        file_id = post_request["content"]["file_id"]
        if file_id:
            file = self._content_manager.get_file_info(principal.id, file_id)
            if not file:
                raise ValidationError("Selected file does not exist.")

    def _get_post_warnings(self, principal: Principal, post: CreatePostRequest):
        warnings: list[str] = []
        if file_id := post["content"]["file_id"]:
            duplicates = RedditMetadataManager(
                self._content_manager
            ).get_all_file_post_instances_for_subreddit(
                principal.id, file_id, post["content"]["subreddit"]
            )
            # TODO: Make thorough error messaging
            if duplicates:
                warnings.append(
                    "This media has been posted to the same Subreddit before"
                )

        return warnings

    def edit_standalone_post(
        self,
        principal: Principal,
        post_request: CreatePostRequest,
        existing_post_id: str,
    ):
        self._validate_single_post(principal, post_request)
        return self._post_scheduler.update_post_as_user(
            principal, post_request, existing_post_id
        )

    def delete_scheduled_post(self, principal: Principal, post_id: str):
        self._post_scheduler.delete_post(principal.id, post_id)

    def get_standalone_post(self, principal: Principal, post_id: str):
        return self._post_scheduler.get_post(principal.id, post_id)

    def get_all_posts(
        self,
        principal: Principal,
        status: Optional[str],
        accounts: list[str],
        subreddits: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
        date_range: Optional[DateRange],
        no_page: bool,
    ):
        return self._post_scheduler.get_posts(
            principal.id,
            principal.context_id,
            status,
            accounts,
            subreddits,
            limit,
            order,
            date_range,
            no_page,
        )

    def get_all_posts_subsequent(self, principal: Principal, cursor: str):
        return self._post_scheduler.get_posts_subsequent_page(principal.id, cursor)

    def get_failed_post_count(self, principal: Principal):
        return self._post_scheduler.get_failure_count(
            principal.id, principal.context_id
        )

    def can_schedule_post(
        self, principal: Principal, scheduled_date: Union[str, datetime]
    ):
        if (post_limit := self.subscription(principal).get_post_limit()) is None:
            return True
        if isinstance(scheduled_date, str):
            dt = get_datetime_from_iso_string(scheduled_date)
        else:
            dt = scheduled_date
        return (
            self._usage_manager.get_cumulative_monthly_scheduled_posts(
                principal.entity_id, dt
            )
            < post_limit
        )

    def get_post_analytics(
        self,
        principal: Principal,
        target_timezone: str,
        start_date: Optional[datetime],
        end_date: Optional[datetime],
        accounts: Optional[list[str]],
        subreddits: Optional[list[str]],
    ):
        if start_date is not None and end_date is not None:
            date_range = AnalyticsDateRange(start_date, end_date)
        else:
            date_range = None
        return self._analytics_manager.get_all_analytics(
            principal.id,
            principal.context_id,
            ZoneInfo(target_timezone),
            date_range,
            accounts,
            subreddits,
        )

    def can_link_reddit_account(
        self,
        principal: Principal,
    ):
        account_limit = self.subscription(principal).reddit_account_connection_limit
        if not account_limit:
            return True
        return (
            self._usage_manager.get_reddit_account_count(principal.entity_id)
            < account_limit
        )

    @abc.abstractmethod
    def can_access_reddit_account(
        self, principal: Principal, account_name: str
    ) -> bool:
        raise NotImplementedError

    def initiate_connect_reddit_account(self, principal: Principal):
        if not self.can_link_reddit_account(principal):
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        url = self._reddit_accessor.initiate_account_connection(
            principal.entity_id, principal.user_id
        )
        return url

    def connect_reddit_account(
        self,
        principal: Principal,
        authorization_response: AuthorizationResponse,
    ):
        if not self.can_link_reddit_account(principal):
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        return self._reddit_accessor.create_connection(
            principal.entity_id,
            principal.user_id,
            authorization_response,
        )

    def get_connected_reddit_accounts(self, principal: Principal):
        return self._reddit_accessor.get_accounts(principal.entity_id)

    def delete_reddit_account_connection(
        self, principal: Principal, account_username: str
    ):
        return self._reddit_accessor.delete_connection(
            principal.entity_id, account_username
        )

    def get_current_month_scheduled_post_count(self, principal: Principal):
        return self._usage_manager.get_cumulative_current_month_scheduled_posts(
            principal.entity_id
        )

    def get_file_usage_stats(self, principal: Principal):
        return self._usage_manager.get_file_quota_info(principal.id)

    def get_base_settings(self, principal: Principal):
        return self._settings_accessor.get_settings(principal.user_id)

    def update_base_settings(self, principal: Principal, settings: dict[str, Any]):
        return self._settings_accessor.set_settings(principal.user_id, settings)

    def _get_reddit_refresh_token(self, principal: Principal, reddit_account_name: str):
        token_data = self._reddit_accessor.get_refresh_token(
            principal.entity_id, reddit_account_name
        )
        if not token_data:
            raise ResourceNotFoundError(
                f'Reddit account "{reddit_account_name}" not linked'
            )
        return token_data

    def _get_nonspecific_reddit_refresh_token(self, principal: Principal):
        return self._reddit_accessor.get_non_specific_refresh_token(principal.entity_id)

    def get_subreddit_rules(
        self,
        principal: Principal,
        subreddit_name: str,
        reddit_account_name: Optional[str],
    ):
        if reddit_account_name:
            token = self._get_reddit_refresh_token(principal, reddit_account_name).token
        else:
            token = self._get_nonspecific_reddit_refresh_token(principal)
            if not token:
                raise ErrorResponse(
                    HTTPStatus.FORBIDDEN,
                    "You must connect at least one Reddit account to do this",
                )
        return self._content_validator.provide_rules(
            subreddit_name, reddit_account_name, self._reddit_secret, token
        )

    def get_subreddit_link_flair(
        self,
        principal: Principal,
        subreddit_name: str,
        reddit_account_name: Optional[str],
    ):
        if reddit_account_name:
            session = self._reddit_accessor.get_authorized_session(
                principal.entity_id, reddit_account_name
            )
        else:
            session = self._reddit_accessor.get_non_specific_authorized_session(
                principal.entity_id
            )
            if not session:
                raise ErrorResponse(
                    HTTPStatus.FORBIDDEN,
                    "You must connect at least one Reddit account to do this",
                )
        result = get_flair_for_subreddit(session, subreddit_name)
        return result

    def import_posts(
        self,
        principal: Principal,
        import_id: str,
        filename: str,
        entries: list[CsvCreatePostRequest],
    ):
        self._importer.write_pending_posts(
            principal.entity_id,
            principal.context_id,
            import_id,
            filename,
            entries,
        )

    def _validate_imported_posts(
        self,
        principal: Principal,
        entries: list[CsvCreatePostRequest],
        import_id: str,
        target_timezone: str,
    ) -> Generator[CsvValidatedPostStub, None, None]:
        logger.debug("Loading cached subreddit rules for import ID %s", import_id)
        self._content_validator.preload_rules(cast(list[CreatePostRequest], entries))
        logger.debug(
            "Finished loading cached subreddit rules for import ID %s", import_id
        )

        tokens: dict[str, Optional[RefreshToken]] = {}
        sessions: dict[str, Optional[requests.Session]] = {}

        for row in entries:

            # This is here for partially completed import cases
            if row["marked_as_scheduled"]:
                yield {"data": row, "display": {"flair": None}}
                continue

            non_dynamic_errors = row.get("errors")
            if non_dynamic_errors is None:
                had_non_dynamic_errors = False
            else:
                had_non_dynamic_errors = (
                    "title" in non_dynamic_errors
                    or "content" in non_dynamic_errors
                    or "link" in non_dynamic_errors
                    or "subreddit" in non_dynamic_errors
                    or "account" in non_dynamic_errors
                    or "flair" in non_dynamic_errors
                )

                if non_dynamic_errors.get("account"):
                    yield {"data": row, "display": {"flair": None}}
                    continue

            try:
                if not is_in_future_with_minute_offset_iso_as_local(
                    row["scheduled_date"], target_timezone, 2
                ):
                    row["errors"] = _append_error(
                        row.get("errors"),
                        "scheduled_date",
                        "Posts must be scheduled in the future, no more than 2 minutes in advance.",
                    )
            except:
                row["errors"] = _append_error(
                    row.get("errors"), "scheduled_date", "Error in date format"
                )

            try:
                token = tokens[row["account"]]
            except KeyError:
                try:
                    token = self._get_reddit_refresh_token(principal, row["account"])
                except ResourceNotFoundError:
                    token = None
                tokens[row["account"]] = token

            try:
                session = sessions[row["account"]]
            except KeyError:
                try:
                    session = self._reddit_accessor.get_authorized_session(
                        principal.entity_id, row["account"]
                    )
                except ResourceNotFoundError:
                    session = None

            if not token or not session:
                row["errors"] = _append_error(
                    row.get("errors"),
                    "account",
                    "Reddit account not linked with PostDaddy",
                )
                token = None
                session = None
            else:
                row["account"] = token.account_name

            if had_non_dynamic_errors or token is None or session is None:
                # If we already have errors in a post, don't bother attempting to perform semantic validation
                yield {"data": row, "display": {"flair": None}}
                continue

            post_errors = self._content_validator.validate_post(
                row, self._reddit_secret, token
            )

            display: CsvCreatePostRequestDisplayData = {"flair": None}
            if row["content"]["flair"]:
                flair_id, flair = self._content_validator.quick_validate_post_flair(
                    session, token.account_name, row
                )
                if flair_id:
                    row["content"]["flair"] = flair_id
                    display["flair"] = flair
                else:
                    post_errors.errors["flair"] = ["Flair does not not exist"]

            errors = post_errors.errors
            if errors:
                for field_name, field_errors in errors.items():
                    row["errors"] = _extend_errors(
                        row.get("errors"), field_name, field_errors
                    )
            row["content"]["subreddit"] = post_errors.subreddit_name

            yield {"data": row, "display": display}

    def get_open_import_sessions(
        self,
        principal: Principal,
    ):
        return self._importer.get_all_active_import_sessions(
            principal.entity_id, principal.context_id
        )

    def get_import_record(self, principal: Principal, import_session_id: str):
        return self._importer.get_import_session(
            principal.entity_id, principal.context_id, import_session_id
        )

    def get_imported_post(
        self, principal: Principal, import_session_id: str, index: int
    ):
        dynamo_post = self._importer.get_pending_post(
            principal.entity_id, principal.context_id, import_session_id, index
        )
        return dynamo_post

    def get_imported_posts(
        self, principal: Principal, import_session_id: str, target_timezone: str
    ):
        posts = self._importer.get_imported_posts_from_session(
            principal.entity_id, principal.context_id, import_session_id
        )
        return list(
            self._validate_imported_posts(
                principal, posts, import_session_id, target_timezone
            )
        )

    def update_imported_post(
        self,
        principal: Principal,
        import_session_id: str,
        index: int,
        post: CreatePostRequest,
    ):
        self._validate_single_post(principal, post)
        self._importer.update_post(
            principal.entity_id,
            principal.context_id,
            import_session_id,
            index,
            post,
        )
        return post

    def delete_imported_post(self, principal: Principal, import_id: str, index: int):
        self._importer.mark_post_as_deleted(
            principal.entity_id, principal.context_id, import_id, index
        )

    def restore_imported_post(self, principal: Principal, import_id: str, index: int):
        self._importer.mark_post_as_restored(
            principal.entity_id, principal.context_id, import_id, index
        )

    def delete_open_import_session(self, principal: Principal, import_id: str):
        self._importer.delete_import_session(
            principal.entity_id, principal.context_id, import_id
        )
        return import_id

    def accept_imported_posts(
        self,
        principal: Principal,
        import_id: str,
        target_timezone: str,
    ):
        accepted: list[int] = []
        to_schedule: list[CsvCreatePostRequest] = []
        errors: dict[int, list[str]] = {}
        all_posts = self._importer.get_imported_posts_from_session(
            principal.entity_id, principal.context_id, import_id
        )
        all_posts = self._validate_imported_posts(
            principal,
            [
                post
                for post in all_posts
                if not post["marked_as_deleted"] and not post["marked_as_scheduled"]
            ],
            import_id,
            target_timezone,
        )
        for post_stub in all_posts:
            post = post_stub["data"]
            csv_index = int(post["csv_index"])
            if post.get("errors"):
                errors[csv_index] = ["Cannot import a post that contains errors."]
                continue
            post["scheduled_date"] = self._compute_scheduled_date_for_import(
                post["scheduled_date"], target_timezone
            )
            if not self.can_schedule_post(principal, post["scheduled_date"]):
                errors[csv_index] = [
                    "Could not schedule post. Exceeds the post limit of your subscription."
                ]
                continue
            to_schedule.append(post)
            self._importer.mark_post_as_scheduled(
                principal.entity_id, principal.context_id, import_id, csv_index
            )
            accepted.append(csv_index)

        self._post_scheduler.schedule_posts(principal, to_schedule)

        if not errors:
            self._importer.complete_import_session(
                principal.entity_id, principal.context_id, import_id
            )

        return accepted, errors

    def _compute_scheduled_date_for_import(
        self, scheduled_date_template: str, target_timezone: str
    ):
        # TODO: Calculate the post times for special values, re-add timezone to all normal times
        dt = get_datetime_from_iso_string(scheduled_date_template)
        dt = dt.replace(tzinfo=ZoneInfo(target_timezone)).astimezone(ZoneInfo("UTC"))
        return get_iso_time_string(dt)

    def request_delete_all_scheduled_posts(self, principal: Principal):
        run_delete_all_scheduled_posts_event(
            principal,
            self._event_manager,
        )

    def get_subreddit_filter_autocompletions(self, principal: Principal):
        pass

    def get_subreddit_filter_autocompletions_for_drafts_list_view(
        self, principal: Principal
    ):
        return self._subreddit_manager.get_subreddits_for_drafts(principal)

    def get_subreddit_filter_autocompletions_for_scheduled_list_view(
        self, principal: Principal
    ):
        return self._subreddit_manager.get_subreddits_for_scheduled_posts(principal)

    def get_subreddit_filter_autocompletions_for_attention_list_view(
        self, principal: Principal
    ):
        return self._subreddit_manager.get_subreddits_for_attention_posts(principal)

    def get_subreddit_filter_autocompletions_for_completed_list_view(
        self, principal: Principal
    ):
        return self._subreddit_manager.get_subreddits_for_completed_posts(principal)

    def get_subreddit_data_for_user(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.get_info_for_subreddit(principal, subreddit_name)

    def favorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.favorite_subreddit(principal, subreddit_name)

    def unfavorite_subreddit(self, principal: Principal, subreddit_name: str):
        return self._subreddit_manager.unfavorite_subreddit(principal, subreddit_name)

    def get_signed_upload_url_params(self, principal: Principal):
        storage_limit = self.subscription(principal).storage_limit
        if storage_limit:
            if self.get_file_usage_stats(principal)["size"] >= storage_limit:
                return None
        return self._uc_authorizer.get_signed_upload_parameters(principal)

    def get_all_files(self, principal: Principal, sort_by: FileSortBy, ascending: bool):
        return self._content_manager.get_files(principal.id, sort_by, ascending, {})

    def get_single_file(self, principal: Principal, file_id: str):
        return self._content_manager.get_file_info(principal.id, file_id)

    def get_all_content_tags(self, principal: Principal):
        return self._tag_manager.get_tags(principal.id)

    def update_content_filename(
        self, principal: Principal, content_id: str, new_filename: str
    ):
        try:
            return self._content_manager.update_file(
                principal.id, content_id, {"filename": new_filename}
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    def update_content_tags(
        self,
        principal: Principal,
        content_ids: list[str],
        tags_to_add: list[str],
        tags_to_delete: list[str],
    ):
        try:
            return self._content_manager.update_file_tags(
                principal.id, content_ids, tags_to_add, tags_to_delete
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    def update_content_comment(
        self, principal: Principal, content_id: str, new_comment: str
    ):
        try:
            return self._content_manager.update_file(
                principal.id, content_id, {"comment": new_comment}
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    def update_content_nsfw_status(
        self, principal: Principal, content_id: str, new_status: bool
    ):
        try:
            return self._content_manager.update_file(
                principal.id, content_id, {"nsfw": new_status}
            )
        except FileDoesNotExistError as e:
            raise ResourceNotFoundError(f"File with id {e.file_id} does not exist")

    def delete_content_files(self, principal: Principal, file_ids: list[str]):
        return self._content_manager.delete_files(principal.id, file_ids)

    def get_file_upload_status_codes(self, file_ids: list[str]):
        return self._content_manager.get_upload_status_codes(file_ids)

    def update_user_attributes(self, principal: Principal, attributes: dict[str, str]):
        return self._user_pool.update_user_attributes(principal.auth_token, attributes)

    def create_content_tag(self, principal: Principal, value: str, color: str):
        return self._tag_manager.create_tag(principal.id, value, color)

    def request_update_email_address(
        self,
        user: User,
        new_email: str,
    ):
        return self._email_updater.update_email_address(
            user.id,
            user.sub,
            new_email,
            user.email,
            user.email_verified,
        )

    def resend_confirm_email_update_email(self, user: User):
        if not user.email_verified:
            self._email_updater.resend_confirm_email_message(user.id, user.email)

    def confirm_update_email_address(self, user: User, confirmation_id: str):
        return self._email_updater.confirm_change_record(
            user.id,
            user.sub,
            confirmation_id,
            user.email_verified,
        )

    def update_user_password(
        self, principal: Principal, previous_password: str, new_password: str
    ):
        return self._user_pool.update_user_password(
            principal.auth_token, previous_password, new_password
        )

    def get_memberships_and_invites(
        self, principal: Principal, override_id: Optional[str]
    ):
        all_associations = self._team_manager.get_memberships_and_invites_for_user(
            override_id if override_id else principal.user_id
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

    def get_imgur_posts(self, principal: Principal, cursor: Optional[str]):
        if cursor:
            return self._post_scheduler.get_imgur_posts_subsequent(principal.id, cursor)
        return self._post_scheduler.get_imgur_posts(principal.id)

    def delete_imgur_post(self, principal: Principal, imgur_link: str):
        return self._post_scheduler.delete_imgur_post(principal.id, imgur_link)


class UserController(Controller):
    def can_access_reddit_account(self, principal: Principal, account_name: str):
        return (
            self._reddit_accessor.get_account(principal.user_id, account_name)
            is not None
        )

    def _can_create_team(self):
        return True

    def create_team(self, principal: Principal, name: str, description: str):
        # Should this logic (checking subscriptions) be one level up? (yes)
        if not self._can_create_team():
            raise LimitError("User cannot create a new team", False)
        return self._team_manager.create_new_team(
            principal.user_id, TeamMetadata(name, description)
        )

    def update_team(
        self,
        principal: Principal,
        team_id: str,
        name: Optional[str],
        description: Optional[str],
    ):
        self._team_manager.update_team_metadata(
            principal.user_id, team_id, name, description
        )

    def get_users_in_team(self, principal: Principal, team_id: str):
        records = self._team_manager.get_team_users(team_id, principal.user_id)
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
        return self._team_manager.delete_team(principal.user_id, team_id)

    def invite_users_to_team(
        self,
        principal: Principal,
        email_addresses: list[str],
        team_id: str,
        contexts: list[str],
    ):
        return self._team_manager.invite_users_to_team(
            principal.entity_id, email_addresses, team_id, contexts, principal.user_id
        )

    def delete_users_from_team(
        self, principal: Principal, emails: list[str], team_id: str
    ):
        return self._team_manager.delete_users_from_team(
            emails, team_id, principal.user_id
        )

    def promote_user_to_admin(
        self, principal: Principal, team_id: str, promotee_user_id: str
    ):
        return self._team_manager.promote_user_to_admin(
            team_id=team_id, promoter_id=principal.user_id, promotee_id=promotee_user_id
        )

    def demote_user_to_member(
        self, principal: Principal, team_id: str, demotee_user_id: str
    ):
        return self._team_manager.demote_user_to_member(
            team_id=team_id, demoter_id=principal.user_id, demotee_id=demotee_user_id
        )

    def accept_team_invite(self, principal: Principal, team_id: str):
        self._team_manager.accept_invite(principal.user_id, team_id)

    def deny_team_invite(self, principal: Principal, team_id: str):
        self._team_manager.deny_invite(principal.user_id, team_id)

    def leave_team(self, principal: Principal, team_id: str):
        self._team_manager.leave_team(principal.user_id, team_id)


def _append_error(
    errors: Optional[dict[str, list[str]]], row_name: str, value_to_append: str
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: [value_to_append]}
    if row_name in errors:
        errors[row_name].append(value_to_append)
    else:
        errors[row_name] = [value_to_append]

    return errors


def _extend_errors(
    errors: Optional[dict[str, list[str]]], row_name: str, values_to_append: list[str]
) -> dict[str, list[str]]:
    if not errors:
        return {row_name: values_to_append}
    if row_name in errors:
        errors[row_name].extend(values_to_append)
    else:
        errors[row_name] = values_to_append

    return errors


class TeamController(Controller):
    def can_access_reddit_account(self, principal: Principal, account_name: str):
        # TODO: Check that user has access to context and that reddit account is within the context
        return True

    def initiate_connect_reddit_account(self, principal: Principal):
        if not self._team_manager.is_user_team_admin(
            principal.user_id, principal.entity_id
        ):
            raise PermissionsError(
                "Cannot link Reddit account. User is not a team admin."
            )
        return super().initiate_connect_reddit_account(principal)

    def connect_reddit_account(
        self, principal: Principal, authorization_response: AuthorizationResponse
    ):
        if not self._team_manager.is_user_team_admin(
            principal.user_id, principal.entity_id
        ):
            raise PermissionsError(
                "Cannot link Reddit account. User is not a team admin."
            )
        return super().connect_reddit_account(principal, authorization_response)

    def delete_reddit_account_connection(
        self, principal: Principal, account_username: str
    ):
        if not self._team_manager.is_user_team_admin(
            principal.user_id, principal.entity_id
        ):
            raise PermissionsError(
                "Cannot delete Reddit account connection. User is not a team admin."
            )
        return super().delete_reddit_account_connection(principal, account_username)

    def request_delete_all_scheduled_posts(
        self,
        principal: Principal,
    ):
        if not self._team_manager.is_user_team_admin(
            principal.user_id, principal.entity_id
        ):
            raise PermissionsError(
                "Cannot delete all scheduled posts. User is not a team admin."
            )
        super().request_delete_all_scheduled_posts(principal)

    # TODO: Enable permissions to only let users delete/edit posts they've created.
