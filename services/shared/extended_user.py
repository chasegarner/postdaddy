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
    cast,
)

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
    DeletionOptions,
    DynamoStandalonePost,
    LifecycleStatus,
    StandalonePost,
    StandalonePostContent,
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
    success,
)
from shared.scheduler import PostScheduler
from shared.settings import SettingsAccessor
from shared.subscription import (
    PersonalSubscriptionTypes,
    Subscription,
    SubscriptionDuration,
    SubscriptionManager,
    SubscriptionType,
)
from shared.types import DateRange, LambdaApiGatewayEvent
from shared.usage import UsageManager
from shared.user import User
from shared.util import get_datetime_from_iso_string, get_iso_time_string


logger = logging.getLogger(__name__)


class Entity(metaclass=abc.ABCMeta):
    def __init__(
        self,
        entity_id: str,
        app_id: str,
        context_id: Optional[str],
        *,
        connections_accessor: RedditConnectionsAccessor,
        settings_accessor: SettingsAccessor,
        subscription_manager: SubscriptionManager,
        post_scheduler: PostScheduler,
        usage_manager: UsageManager,
        importer: RedditPostImporter,
        reddit_secret: RedditSecret,
    ):
        self._id = entity_id
        self._app_id = app_id
        self._context_id = context_id
        self._reddit_accessor = connections_accessor
        self._settings_accessor = settings_accessor
        self._subscription_manager = subscription_manager
        self._post_scheduler = post_scheduler
        self._usage_manager = usage_manager
        self._importer = importer
        self._reddit_secret = reddit_secret

    @functools.cached_property
    def subscription(self) -> Subscription:
        raise NotImplementedError

    @abc.abstractmethod
    def update_subscription_DEBUG(
        self, type: SubscriptionType, duration: SubscriptionDuration
    ) -> None:
        # This method will not work in prod due to IAM permission failures.
        raise NotImplementedError

    def schedule_standalone_post(
        self,
        post: StandalonePostContent,
        user_id: str,
        scheduled_date: str,
        account_name: str,
        deletion_options: Optional[DeletionOptions],
    ):
        full_post = self._validate_new_post(
            post, user_id, scheduled_date, account_name, deletion_options
        )
        if not self.can_access_reddit_account(account_name):
            raise PermissionsError("Reddit account not recognized.")
        if self.can_schedule_post(scheduled_date):
            self._post_scheduler.schedule_post(full_post)
        else:
            subscription_expired = not self.subscription.is_free_subscription()
            raise LimitError(
                "Cannot schedule a post. Subscription is not active."
                if subscription_expired
                else "Post limit exceeded. You must upgrade your account to increase your post limit.",
                caused_by_expiry=subscription_expired,
            )

    def _validate_new_post(
        self,
        post: StandalonePostContent,
        user_id: str,
        scheduled_date: str,
        account_name: str,
        deletion_options: Optional[DeletionOptions],
    ):
        full_post = self._create_standalone_post_from_request(
            post, user_id, account_name, scheduled_date, deletion_options
        ).as_dict()
        token = self._get_reddit_refresh_token(full_post["account"])
        ContentValidator(self._reddit_secret, token).validate_post(full_post)
        return full_post

    def _create_standalone_post_from_request(
        self,
        content: StandalonePostContent,
        user_id: str,
        reddit_account: str,
        scheduled_date: str,
        deletion_options: Optional[DeletionOptions],
        id_: Optional[str] = None,
    ):
        # TODO: Validate user is a member of the specified team, if one exists
        current_date = get_iso_time_string()
        return StandalonePost(
            id=generate_id() if id_ is None else id_,
            app_id=self._app_id,
            team_id=self._id.split("_")[-1],
            context_id=self._context_id,
            account=reddit_account,
            contents=content,
            scheduled_date=scheduled_date,
            lifecycle_status=LifecycleStatus.SCHEDULED,
            status="scheduled",
            date_created=current_date,
            created_by=user_id,
            date_updated=current_date,
            last_updated_by=user_id,
            posted_date=None,
            service="reddit",
            url=None,
            failure_reason=None,
            deletion_date=None,
            deletion_options=deletion_options,
        )

    def edit_standalone_post(
        self,
        post: StandalonePostContent,
        user_id: str,
        scheduled_date: str,
        account_name: str,
        deletion_options: Optional[DeletionOptions],
        post_id: str,
    ):
        if not self.can_access_reddit_account(account_name):
            raise PermissionsError("Reddit account not recognized.")
        full_post = self._create_standalone_post_from_request(
            post, user_id, account_name, scheduled_date, deletion_options, post_id
        ).as_dict()
        token = self._get_reddit_refresh_token(full_post["account"])
        ContentValidator(self._reddit_secret, token).validate_post(full_post)
        self._post_scheduler.update_post_as_user(full_post)

    def delete_scheduled_post(self, post_id: str):
        self._post_scheduler.delete_post(self._id, post_id)

    def get_standalone_post(self, post_id: str):
        return self._post_scheduler.get_post(self._id, post_id)

    def get_all_posts(
        self,
        status: Optional[str],
        context: str,
        accounts: list[str],
        subreddits: list[str],
        limit: int,
        order: Literal["ascending", "descending"],
        range: Optional[DateRange],
        all: bool,
    ):
        return self._post_scheduler.get_posts(
            self._id, context, status, accounts, subreddits, limit, order, range, all
        )

    def get_all_posts_subsequent(self, cursor: str):
        return self._post_scheduler.get_posts_subsequent_page(self._id, cursor)

    def get_failed_post_count(self, context: str):
        return self._post_scheduler.get_failure_count(self._id, context)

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

    def initiate_connect_reddit_account(self, user_id: str):
        if not self.can_link_reddit_account():
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        url = self._reddit_accessor.initiate_account_connection(
            self._id, user_id, self._reddit_secret
        )
        return url

    def connect_reddit_account(
        self,
        user_id: str,
        authorization_response: AuthorizationResponse,
    ):
        if not self.can_link_reddit_account():
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        return self._reddit_accessor.create_connection(
            self._id,
            user_id,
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

    def get_base_settings(self, override_id: Optional[str]):
        return self._settings_accessor.get_settings(
            override_id if override_id else self._id
        )

    def update_base_settings(
        self, settings: dict[str, Any], override_id: Optional[str]
    ):
        return self._settings_accessor.set_settings(
            override_id if override_id else self._id, settings
        )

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

    def import_posts(self, import_id: str):
        self._validate_new_post()
        self._importer.write_temporary_posts(self._id)

    def get_open_import_sessions(self) -> list[str]:
        return self._importer.get_active_imports(self._id)

    def get_import_record(self, file_checksum: str):
        return self._importer.get_upload_record(self._id, file_checksum)

    def get_imported_posts(self, import_session_id: str) -> list[DynamoStandalonePost]:
        return self._importer.get_imported_posts(self._id, import_session_id)

    def accept_imported_posts(
        self, import_id: str, accepted_posts: list[str]
    ) -> list[str]:
        # Returned results are errors
        return []


class ConnectedUser(Entity):
    @functools.cached_property
    def subscription(self):
        return self._subscription_manager.get_personal_subscription(self._id)

    def update_subscription_DEBUG(
        self, type: SubscriptionType, duration: SubscriptionDuration
    ):
        type = cast(PersonalSubscriptionTypes, type)
        return self._subscription_manager.write_personal_subscription(
            self._id, type, duration
        )

    def can_access_reddit_account(self, account_name: str):
        return self._reddit_accessor.get_account(self._id, account_name) is not None

    @classmethod
    def empty(cls):
        # TODO: This is hole in the design for sure...
        return cls(
            "",
            "",
            "",
            connections_accessor=cast(Any, None),
            settings_accessor=cast(Any, None),
            subscription_manager=cast(Any, None),
            post_scheduler=cast(Any, None),
            usage_manager=cast(Any, None),
            importer=cast(Any, None),
            reddit_secret=cast(Any, None),
        )


class Team(Entity):
    @functools.cached_property
    def subscription(self):
        return self._subscription_manager.get_team_subscription("", self._id)

    def update_subscription_DEBUG(
        self, type: SubscriptionType, duration: SubscriptionDuration
    ) -> None:
        raise NotImplementedError

    def can_access_reddit_account(self, account_name: str):
        # Check that user has access to context and that reddit account is within the context
        return False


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
    debug: bool,
):
    if is_cors_request(event):
        return success()

    context = build_request_context(event, debug)

    try:
        route_info: TypedEntry = routes[context.path][context.method]
    except KeyError:
        return respond(HTTPStatus.NOT_FOUND, body=event if debug else None)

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
        return respond_with_error(e.status_code, e.message, exception=e, debug=debug)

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
            HTTPStatus.FORBIDDEN, e.reason, exception=e, debug=debug
        )
    except PreconditionError as e:
        # TODO: Alert/metric on this error
        response = respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR, e.reason, debug=debug
        )
    except InvalidInputError as e:
        response = respond_with_error(HTTPStatus.BAD_REQUEST, e.reason, debug=debug)
    except ResourceNotFoundError as e:
        response = respond_with_error(HTTPStatus.NOT_FOUND, e.reason, debug=debug)
    except ErrorResponse as e:
        response = respond_with_error(
            e.status_code, e.message, exception=e, debug=debug
        )
    except ValidationError as e:
        response = respond_with_error(
            HTTPStatus.BAD_REQUEST, e.messages, exception=e, debug=debug
        )
    except Exception as e:
        # response = respond_with_error(
        #     HTTPStatus.INTERNAL_SERVER_ERROR,
        #     "Unhandled exception",
        #     exception=e,
        #     debug=debug,
        # )
        logger.exception("Unhandled exception")
        raise

    return response
