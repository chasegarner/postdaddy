import abc
from enum import Enum
from http import HTTPStatus
from typing import Any, Callable, NamedTuple, Tuple, TypedDict, Union

from scheduler.scheduler import PostScheduler
from shared.model import StandalonePost
from shared.reddit.authorization import AuthorizationResponse, RedditConnectionsAccessor
from shared.routing import (
    build_request_context,
    ErrorResponse,
    is_cors_request,
    RequestContext,
    respond,
    respond_with_error,
    success,
)
from shared.types import LambdaApiGatewayEvent
from shared.user import User


class PersonalSubscriptionTypes(Enum):
    NONE = "NONE"
    BASIC = "BASIC"
    PLUS = "PLUS"
    UNLIMITED = "UNLIMITED"


class TeamSubscriptionTypes(Enum):
    SMALL_BUSINESS = "SMALL_BUSINESS"
    ENTERPRISE = "ENTERPRISE"


class Entity(metaclass=abc.ABCMeta):
    def __init__(
        self,
        entity_id: str,
        *,
        connections_accessor: RedditConnectionsAccessor,
        post_scheduler: PostScheduler
    ):
        self._id = entity_id
        self._reddit_accessor = connections_accessor
        # self._subscriptions_accessor = SubscriptionsAccessor() # type: ignore
        # self._usage_accessor = UsageAccessor() # type: ignore
        self._post_scheduler = post_scheduler

    def schedule_standalone_post(self, post: StandalonePost):
        if self.is_within_post_limits():
            self._post_scheduler.schedule_post(post)
        else:
            raise LimitError

    def delete_scheduled_post(self, post_id: str):
        self._post_scheduler.delete_post(self._id, StandalonePost.TYPE, post_id)

    def get_standalone_post(self, post_id: str):
        return self._post_scheduler.get_post(self._id, post_id)

    @abc.abstractmethod
    def get_active_subscription(
        self,
    ) -> Union[PersonalSubscriptionTypes, TeamSubscriptionTypes]:
        raise NotImplementedError

    @abc.abstractmethod
    def is_within_post_limits(self) -> bool:
        raise NotImplementedError

    @abc.abstractmethod
    def has_content_manager_access(self) -> bool:
        raise NotImplementedError

    def connect_reddit_account(
        self, user_id: str, authorization_response: AuthorizationResponse
    ):
        return self._reddit_accessor.create_connection(
            self._id, user_id, authorization_response
        )

    def get_connected_reddit_accounts(self):
        return self._reddit_accessor.get_accounts(self._id)

    def delete_reddit_account_connection(self, account_username: str):
        return self._reddit_accessor.delete_connection(self._id, account_username)


class ConnectedUser(Entity):
    def get_active_subscription(self) -> PersonalSubscriptionTypes:
        # Lookup: app_user_id:PERSONAL
        # If no entry, no subscription
        # If entry, check that expiry date not passed
        return PersonalSubscriptionTypes.UNLIMITED

    def get_post_count_for_current_period(self):
        pass

    def get_post_limit(self):
        pass

    def has_content_manager_access(self):
        return self.get_active_subscription() not in [
            PersonalSubscriptionTypes.NONE,
            PersonalSubscriptionTypes.BASIC,
        ]

    def is_within_post_limits(self):
        return False


class Team(Entity):
    def is_within_post_limits(self):
        return True

    def has_content_manager_access(self):
        return True

    def get_active_subscription(self) -> TeamSubscriptionTypes:
        raise NotImplementedError


UserResolver = Callable[[RequestContext], Tuple[User, Entity]]
SingleEntry = Callable[[RequestContext, Entity, User], dict[str, Any]]
RouteOptions = NamedTuple(
    "RouteOptions",
    [
        ("entry", SingleEntry),
        ("user_resolver", UserResolver),
    ],
)
Entry = Union[SingleEntry, RouteOptions]


class Methods(TypedDict, total=False):
    GET: Entry
    POST: Entry
    DELETE: Entry
    PUT: Entry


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
        route_info: Entry = routes[context.path][context.method]
    except KeyError:
        return respond(HTTPStatus.NOT_FOUND, body=event if debug else None)

    if isinstance(route_info, RouteOptions):
        handler_function = route_info.entry
        the_user, entity = route_info.user_resolver(context)
    elif isinstance(route_info, SingleEntry):
        handler_function = route_info
        the_user, entity = default_user_resolver(context)
    else:
        raise TypeError

    try:
        response = handler_function(
            context,
            entity,
            the_user,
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


class LimitError(Exception):
    pass
