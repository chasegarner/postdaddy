# TODO: Rename to identity?

import abc
import functools
from http import HTTPStatus
import logging
from typing import (
    Any,
    Callable,
    Literal,
    NamedTuple,
    Optional,
    Tuple,
    TypeVar,
    TypedDict,
    Union,
)

from shared.deletion import make_delete_scheduled_posts_event
from shared.error import (
    InvalidInputError,
    LimitError,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
    ValidationError,
)
from shared.importer import RedditPostImporter
from shared.model import (
    LifecycleStatus,
    StandalonePost,
    StandalonePostStub,
    generate_id,
)
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    RedditSecret,
)
from shared.reddit.validator import ContentValidator
from shared.routing import (
    build_request_context,
    ErrorResponse,
    is_cors_request,
    RequestContext,
    respond,
    respond_with_error,
)
from shared.scheduler import PostScheduler
from shared.settings import SettingsAccessor
from shared.sqs import SqsAdapter
from shared.subscription import (
    SubscriptionDuration,
    SubscriptionManager,
    SubscriptionType,
)
from shared.teams import TeamManager, TeamMetadata
from shared.types import DateRange, LambdaApiGatewayEvent
from shared.usage import UsageManager
from shared.user import User
from shared.util import (
    get_datetime_from_iso_string,
    get_gravitar,
    get_iso_time_string,
    is_in_future_with_minute_offset_iso,
)


logger = logging.getLogger(__name__)


class Entity(metaclass=abc.ABCMeta):
    def __init__(
        self,
        entity_id: str,
        context_id: Optional[str],
        user: User,
        *,
        connections_accessor: RedditConnectionsAccessor,
        settings_accessor: SettingsAccessor,
        subscription_manager: SubscriptionManager,
        post_scheduler: PostScheduler,
        usage_manager: UsageManager,
        importer: RedditPostImporter,
        reddit_secret: RedditSecret,
        event_queue_adapter: SqsAdapter,
        team_manager: TeamManager,
    ):
        self._id = entity_id
        self._context_id = context_id if context_id is not None else "PERSONAL"
        self._user = user
        self._reddit_accessor = connections_accessor
        self._settings_accessor = settings_accessor
        self._subscription_manager = subscription_manager
        self._post_scheduler = post_scheduler
        self._usage_manager = usage_manager
        self._importer = importer
        self._reddit_secret = reddit_secret
        self._event_queue_adapter = event_queue_adapter
        self._team_manager = team_manager

    @functools.cached_property
    def subscription(self):
        return self._subscription_manager.get_subscription(self._id)

    def update_subscription_DEBUG(
        self, type: SubscriptionType, duration: SubscriptionDuration
    ):
        # TODO: This method should not work in prod due to IAM permission failures on the subscription table.
        return self._subscription_manager.write_subscription(self._id, type, duration)

    def schedule_standalone_post(self, post_stub: StandalonePostStub):
        full_post = self._build_and_validate_new_post(post_stub)
        if not self.can_access_reddit_account(post_stub.post_parameters.account):
            raise PermissionsError("Reddit account not recognized.")
        if self.can_schedule_post(post_stub.post_parameters.scheduled_date):
            self._post_scheduler.schedule_post(full_post)
        else:
            subscription_expired = not self.subscription.is_free_subscription()
            raise LimitError(
                "Cannot schedule a post. Subscription is not active."
                if subscription_expired
                else "Post limit exceeded. You must upgrade your account to increase your post limit.",
                caused_by_expiry=subscription_expired,
            )
        return full_post

    def _build_and_validate_new_post(self, post_stub: StandalonePostStub):
        full_post = self._create_standalone_post_from_request(post_stub).as_dict()
        token = self._get_reddit_refresh_token(full_post["account"])
        ContentValidator(self._reddit_secret, token).validate_post(full_post)
        return full_post

    def _create_standalone_post_from_request(
        self,
        post_stub: StandalonePostStub,
        id_: Optional[str] = None,
    ):
        # TODO: Validate user is a member of the specified team, if one exists
        current_date = get_iso_time_string()
        post_stub.csv_index
        return StandalonePost(
            id=generate_id() if id_ is None else id_,
            principal_id=self._id,
            context_id=self._context_id,
            account=post_stub.post_parameters.account,
            contents=post_stub.content,
            scheduled_date=post_stub.post_parameters.scheduled_date,
            lifecycle_status=LifecycleStatus.SCHEDULED,
            status="scheduled",
            date_created=current_date,
            created_by=self._user.id,
            date_updated=current_date,
            last_updated_by=self._user.id,
            posted_date=None,
            service="reddit",
            url=None,
            failure_reason=None,
            deletion_date=None,
            deletion_options=post_stub.post_parameters.deletion_options,
            from_csv=post_stub.csv_index is not None,
        )

    def edit_standalone_post(
        self,
        post_stub: StandalonePostStub,
        post_id: str,
    ):
        if not self.can_access_reddit_account(post_stub.post_parameters.account):
            raise PermissionsError("Reddit account not recognized.")
        full_post = self._create_standalone_post_from_request(
            post_stub, post_id
        ).as_dict()
        token = self._get_reddit_refresh_token(full_post["account"])
        ContentValidator(self._reddit_secret, token).validate_post(full_post)
        self._post_scheduler.update_post_as_user(full_post)
        return full_post

    def delete_scheduled_post(self, post_id: str):
        self._post_scheduler.delete_post(self._id, post_id)

    def get_standalone_post(self, post_id: str):
        return self._post_scheduler.get_post(self._id, post_id)

    def get_all_posts(
        self,
        status: Optional[str],
        accounts: list[str],
        subreddits: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
        range: Optional[DateRange],
        all: bool,
    ):
        return self._post_scheduler.get_posts(
            self._id,
            self._context_id,
            status,
            accounts,
            subreddits,
            limit,
            order,
            range,
            all,
        )

    def get_all_posts_subsequent(self, cursor: str):
        return self._post_scheduler.get_posts_subsequent_page(self._id, cursor)

    def get_failed_post_count(self):
        return self._post_scheduler.get_failure_count(self._id, self._context_id)

    def can_schedule_post(self, scheduled_date: str):
        if (post_limit := self.subscription.get_post_limit()) is None:
            return True
        dt = get_datetime_from_iso_string(scheduled_date)
        return (
            self._usage_manager.get_cumulative_monthly_scheduled_posts(self._id, dt)
            < post_limit
        )

    def can_link_reddit_account(self):
        account_limit = self.subscription.reddit_account_connection_limit
        if not account_limit:
            return True
        return self._usage_manager.get_reddit_account_count(self._id) < account_limit

    @abc.abstractmethod
    def can_access_reddit_account(self, account_name: str) -> bool:
        raise NotImplementedError

    def initiate_connect_reddit_account(self):
        if not self.can_link_reddit_account():
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        url = self._reddit_accessor.initiate_account_connection(
            self._id, self._user.id, self._reddit_secret
        )
        return url

    def connect_reddit_account(
        self,
        authorization_response: AuthorizationResponse,
    ):
        if not self.can_link_reddit_account():
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        return self._reddit_accessor.create_connection(
            self._id,
            self._user.id,
            self._reddit_secret,
            authorization_response,
        )

    def get_connected_reddit_accounts(self):
        return self._reddit_accessor.get_accounts(self._id)

    def delete_reddit_account_connection(self, account_username: str):
        return self._reddit_accessor.delete_connection(
            self._id, account_username, self._reddit_secret
        )

    def get_current_month_post_stats(self):
        return {
            "limit": self.subscription.get_post_limit(),
            "scheduled": self._usage_manager.get_cumulative_current_month_scheduled_posts(
                self._id
            ),
        }

    def get_base_settings(self):
        return self._settings_accessor.get_settings(self._user.id)

    def update_base_settings(self, settings: dict[str, Any]):
        return self._settings_accessor.set_settings(self._user.id, settings)

    def _get_reddit_refresh_token(self, reddit_account_name: str):
        return self._reddit_accessor.get_refresh_token(self._id, reddit_account_name)

    def _get_nonspecific_reddit_refresh_token(self):
        return self._reddit_accessor.get_non_specific_refresh_token(self._id)

    def get_subreddit_rules(
        self,
        subreddit_name: str,
        reddit_account_name: Optional[str],
    ):
        if reddit_account_name:
            token = self._get_reddit_refresh_token(reddit_account_name)
        else:
            token = self._get_nonspecific_reddit_refresh_token()
            if not token:
                raise ErrorResponse(
                    HTTPStatus.FORBIDDEN,
                    "You must connect at least one Reddit account to do this",
                )
        return ContentValidator(self._reddit_secret, token).provide_rules(
            subreddit_name, reddit_account_name
        )

    def import_posts(self, import_id: str, entries: list[StandalonePostStub]):
        self._importer.write_temporary_posts(
            self._id,
            self._context_id,
            import_id,
            [post for post in self._validate_imported_posts(entries)],
        )

    def _validate_imported_posts(self, entries: list[StandalonePostStub]):
        for row in entries:
            new_row = row.as_import_dict()
            if row.errors is not None:
                # If we already have errors in a post, don't bother attempting to perform semantic validation
                yield new_row
                continue
            try:
                token = self._get_reddit_refresh_token(new_row["account"])
            except ResourceNotFoundError:
                # TODO: This will replace any other error on the account field. This entire approach is janky as fuck and needs cleanup.
                try:
                    new_row["errors"] = {
                        **new_row["errors"],
                        "account": "Reddit account not connected to Agent",
                    }
                except KeyError:
                    new_row["errors"] = {
                        "account": "Reddit account not connected to Agent"
                    }
            else:
                # TODO: Creating a new validator every time is so fucking inefficient
                errors = ContentValidator(self._reddit_secret, token).get_post_errors(
                    new_row
                )
                if errors:
                    try:
                        new_row["errors"] = {**new_row["errors"], **errors}
                    except KeyError:
                        new_row["errors"] = errors
            yield new_row

    def get_open_import_sessions(self) -> list[str]:
        return self._importer.get_active_imports(self._id, self._context_id)

    def get_import_record(self, file_checksum: str):
        return self._importer.get_upload_record(
            self._id, self._context_id, file_checksum
        )

    def get_imported_posts(self, import_session_id: str):
        return self._importer.get_imported_posts(
            self._id, self._context_id, import_session_id
        )

    def accept_imported_posts(self, import_id: str, accepted_posts: list[str]):
        errors: dict[str, list[str]] = {}
        posts_to_add = set(accepted_posts)
        all_posts = self._importer.get_imported_posts(
            self._id, self._context_id, import_id
        )
        for post in all_posts:
            if post["csv_index"] not in posts_to_add:
                continue
            if post.get("errors"):
                errors[post["csv_index"]] = [
                    "Cannot import a post that contains errors."
                ]
                continue
            if not is_in_future_with_minute_offset_iso(post["scheduled_date"], 10):
                errors[post["csv_index"]] = [
                    "Posts must be scheduled in the future, no more than 10 minutes in advance."
                ]
                continue
            if not self.can_access_reddit_account(post["account"]):
                errors[post["csv_index"]] = [
                    f"Agent account has no access to Reddit account \"{post['account']}\"."
                ]
                continue
            if not self.can_schedule_post(post["scheduled_date"]):
                errors[post["csv_index"]] = [
                    "Could not schedule post. Exceeds the post limit of your subscription."
                ]
                continue
            full_post = self._create_standalone_post_from_request(
                StandalonePostStub.from_import_dict(post)
            ).as_dict()
            self._post_scheduler.schedule_post(full_post)

        self._importer.complete_accepted_posts(self._id, self._context_id, import_id)

        return errors

    def request_delete_all_scheduled_posts(self):
        payload = make_delete_scheduled_posts_event(
            self._id, self._context_id, self._user.id
        )
        self._event_queue_adapter.enqueue(payload)

    def get_memberships_and_invites(self, override_id: Optional[str]):
        all_associations = self._team_manager.get_memberships_and_invites_for_user(
            override_id if override_id else self._id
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

    def get_users_in_team(self, team_id: str):
        records = self._team_manager.get_team_users(team_id, self._id)
        return [
            {
                "name": record.name if not record.pending else "",
                "email": record.email,
                "image": get_gravitar(record.email),
                "confirmed": not record.pending,
                "role": record.role,
            }
            for record in records
        ]


class ConnectedUser(Entity):
    def can_access_reddit_account(self, account_name: str):
        return self._reddit_accessor.get_account(self._id, account_name) is not None

    def _can_create_team(self):
        return True

    def create_team(self, name: str, description: str):
        # Should this logic (checking subscriptions) be one level up? (yes)
        if not self._can_create_team():
            raise LimitError("User cannot create a new team", False)
        return self._team_manager.create_new_team(
            self._id, TeamMetadata(name, description)
        )

    def update_team(self, team_id: str, name: str, description: str):
        self._team_manager.update_team_metadata(
            self._id, team_id, TeamMetadata(name, description)
        )

    def delete_team(self, team_id: str):
        return self._team_manager.delete_team(self._id, team_id)

    def invite_users_to_team(
        self, email_addresses: list[str], team_id: str, contexts: list[str]
    ):
        return self._team_manager.invite_users_to_team(
            email_addresses, team_id, contexts, self._id
        )

    def delete_users_from_team(self, emails: list[str], team_id: str):
        return self._team_manager.delete_users_from_team(emails, team_id, self._id)

    def accept_team_invite(self, team_id: str):
        self._team_manager.accept_invite(self._id, team_id)

    def deny_team_invite(self, team_id: str):
        self._team_manager.deny_invite(self._id, team_id)

    def leave_team(self, team_id: str):
        self._team_manager.leave_team(self._id, team_id)


class Team(Entity):
    def can_access_reddit_account(self, account_name: str):
        # TODO: Check that user has access to context and that reddit account is within the context
        return True

    def initiate_connect_reddit_account(self):
        if not self._team_manager.is_user_team_admin(self._user.id, self._id):
            raise PermissionsError(
                "Cannot link Reddit account. User is not a team admin."
            )
        return super().initiate_connect_reddit_account()

    def connect_reddit_account(self, authorization_response: AuthorizationResponse):
        if not self._team_manager.is_user_team_admin(self._user.id, self._id):
            raise PermissionsError(
                "Cannot link Reddit account. User is not a team admin."
            )
        return super().connect_reddit_account(authorization_response)

    def delete_reddit_account_connection(self, account_username: str):
        if not self._team_manager.is_user_team_admin(self._user.id, self._id):
            raise PermissionsError(
                "Cannot delete Reddit account connection. User is not a team admin."
            )
        return super().delete_reddit_account_connection(account_username)

    def request_delete_all_scheduled_posts(self):
        if not self._team_manager.is_user_team_admin(self._user.id, self._id):
            raise PermissionsError(
                "Cannot delete all scheduled posts. User is not a team admin."
            )
        super().request_delete_all_scheduled_posts()

    # TODO: Enable permissions to only let users delete/edit posts they've created.


# The use of this TypeVar provides little value as Python type checkers
# are limited in enforcing that that type that goes in one function is
# the same that comes out of another. Basicallly, this isn't doing what
# I want it to do, but it enables "Any" as an option on route handlers.
PayloadType = TypeVar("PayloadType", bound=Any)

PayloadConverter = Callable[[RequestContext], PayloadType]
UserResolver = Callable[[RequestContext], Tuple[User, Entity]]
SingleEntry = Callable[[PayloadType, Entity, User], dict[str, Any]]
RouteOptions = NamedTuple(
    "RouteOptions",
    [
        ("entry", SingleEntry[PayloadType]),
        ("payload_converter", PayloadConverter[PayloadType]),
        ("user_resolver", UserResolver),
    ],
)
Entry = Union[SingleEntry[PayloadType], RouteOptions]

TypedEntry = Entry[Union[Any, RequestContext]]


class Methods(TypedDict, total=False):
    GET: TypedEntry
    POST: TypedEntry
    DELETE: TypedEntry
    PUT: TypedEntry


RoutingTable = dict[str, Methods]


def run_principal_router(
    event: LambdaApiGatewayEvent,
    default_user_resolver: UserResolver,
    routes: RoutingTable,
    is_dev_stage: bool,
):
    if is_cors_request(event):
        return respond(HTTPStatus.OK)

    try:
        context = build_request_context(event, is_dev_stage)
    except ErrorResponse as e:
        return respond_with_error(
            e.status_code, e.message, exception=e, show_exception=is_dev_stage
        )
    except Exception as e:
        logger.exception("Unhandled exception while building request context")
        if is_dev_stage:
            return respond_with_error(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Unhandled exception",
                exception=e,
                show_exception=is_dev_stage,
            )
        else:
            raise

    try:
        route_info: TypedEntry = routes[context.path][context.method]
    except KeyError:
        return respond(HTTPStatus.NOT_FOUND, body=event if is_dev_stage else None)

    try:
        if isinstance(route_info, Callable):
            handler_function = route_info
            payload = context
            the_user, entity = default_user_resolver(context)
        else:
            handler_function = route_info.entry
            try:
                payload = route_info.payload_converter(context)
            except ValidationError as e:
                raise ErrorResponse(HTTPStatus.BAD_REQUEST, e.messages)
            the_user, entity = route_info.user_resolver(context)
    except ErrorResponse as e:
        return respond_with_error(
            e.status_code, e.message, exception=e, show_exception=is_dev_stage
        )
    except Exception as e:
        logger.exception("Unhandled exception")
        if is_dev_stage:
            return respond_with_error(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Unhandled exception",
                exception=e,
                show_exception=is_dev_stage,
            )
        else:
            raise

    try:
        response = handler_function(
            payload,
            entity,
            the_user,
        )
    except LimitError as e:
        response = respond(
            HTTPStatus.PAYMENT_REQUIRED if e.caused_by_expiry else HTTPStatus.FORBIDDEN,
            e.explanation,
        )
    except PermissionsError as e:
        response = respond_with_error(
            HTTPStatus.FORBIDDEN, e.reason, exception=e, show_exception=is_dev_stage
        )
    except PreconditionError as e:
        # TODO: Alert/metric on this error
        response = respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR, e.reason, show_exception=is_dev_stage
        )
    except InvalidInputError as e:
        response = respond_with_error(
            HTTPStatus.BAD_REQUEST, e.reason, show_exception=is_dev_stage
        )
    except ResourceNotFoundError as e:
        response = respond_with_error(
            HTTPStatus.NOT_FOUND, e.reason, show_exception=is_dev_stage
        )
    except ErrorResponse as e:
        response = respond_with_error(
            e.status_code, e.message, exception=e, show_exception=is_dev_stage
        )
    except ValidationError as e:
        response = respond_with_error(
            HTTPStatus.BAD_REQUEST, e.messages, exception=e, show_exception=is_dev_stage
        )
    except Exception as e:
        logger.exception("Unhandled exception")
        if is_dev_stage:
            response = respond_with_error(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                "Unhandled exception",
                exception=e,
                show_exception=is_dev_stage,
            )
        else:
            raise

    return response
