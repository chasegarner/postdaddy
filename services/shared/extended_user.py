import abc
import functools
from http import HTTPStatus
from typing import Any, Callable, NamedTuple, Optional, Tuple, TypeVar, TypedDict, Union

from scheduler.scheduler import PostScheduler
from shared.error import LimitError, ValidationError
from shared.model import StandalonePost
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    RedditSecret,
)
from shared.routing import (
    build_request_context,
    ErrorResponse,
    is_cors_request,
    RequestContext,
    respond,
    respond_with_error,
    success,
)
from shared.subscription import (
    Subscription,
    SubscriptionManager,
)
from shared.types import LambdaApiGatewayEvent
from shared.usage import UsageManager
from shared.user import User
from shared.util import get_datetime_from_iso_string


class Entity(metaclass=abc.ABCMeta):
    def __init__(
        self,
        entity_id: str,
        *,
        connections_accessor: RedditConnectionsAccessor,
        subscription_manager: SubscriptionManager,
        post_scheduler: PostScheduler,
        usage_manager: UsageManager,
    ):
        self._id = entity_id
        self._reddit_accessor = connections_accessor
        self._subscription_manager = subscription_manager
        self._post_scheduler = post_scheduler
        self._usage_manager = usage_manager

    @functools.cached_property
    def subscription(self) -> Subscription:
        raise NotImplementedError

    def schedule_standalone_post(self, post: StandalonePost):
        # TODO: Must take the date of the post into account here...
        if self.can_schedule_post(post.scheduled_date):
            self._post_scheduler.schedule_post(post)
        else:
            subscription_expired = not self.subscription.is_free_subscription()
            raise LimitError(
                "Cannot schedule a post. Subscription is not active."
                if subscription_expired
                else "Post limit exceeded. You must upgrade your account to increase your post limit.",
                caused_by_expiry=subscription_expired,
            )

    def delete_scheduled_post(self, post_id: str):
        self._post_scheduler.delete_post(self._id, StandalonePost.TYPE, post_id)

    def get_standalone_post(self, post_id: str):
        return self._post_scheduler.get_post(self._id, post_id)

    def get_all_posts(
        self,
        status: Optional[str],
        accounts: list[str],
        limit: int,
    ):
        return self._post_scheduler.get_posts(self._id, status, accounts, limit)

    def get_all_posts_subsequent(self, cursor: str):
        return self._post_scheduler.get_posts_subsequent_page(self._id, cursor)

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

    def initiate_connect_reddit_account(
        self, user_id: str, reddit_secret: RedditSecret
    ):
        if not self.can_link_reddit_account():
            raise LimitError(
                "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
                False,
            )
        url = self._reddit_accessor.initiate_account_connection(
            self._id, user_id, reddit_secret
        )
        return url

    def connect_reddit_account(
        self,
        user_id: str,
        reddit_secret: RedditSecret,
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
            reddit_secret,
            authorization_response,
        )

    def get_connected_reddit_accounts(self):
        return self._reddit_accessor.get_accounts(self._id)

    def delete_reddit_account_connection(
        self, account_username: str, reddit_secret: RedditSecret
    ):
        return self._reddit_accessor.delete_connection(
            self._id, account_username, reddit_secret
        )

    def get_current_month_post_stats(self):
        return {
            "limit": self.subscription.get_post_limit(),
            "scheduled": self._usage_manager.get_cumulative_current_month_scheduled_posts(
                self._id
            ),
        }


class ConnectedUser(Entity):
    @functools.cached_property
    def subscription(self):
        return self._subscription_manager.get_personal_subscription(self._id)


class Team(Entity):
    @functools.cached_property
    def subscription(self):
        return self._subscription_manager.get_team_subscription("", self._id)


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
    except ErrorResponse as e:
        response = respond_with_error(
            e.status_code, e.message, exception=e, debug=debug
        )
    except Exception as e:
        response = respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Unhandled exception",
            exception=e,
            debug=debug,
        )

    return response
