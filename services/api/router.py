import functools
import logging
from typing import Any, Callable

from .controller import TeamController, UserController
from indexing.handlers.subreddit_rules.handler import SubredditRulesHandler
from shared.analytics import AnalyticsManager
from shared.dynamo import DynamoAdapter
from shared.email import EmailUpdater, EmailSender
from shared.error import PermissionsError
from shared.event_manager import EventManager
from shared.importer import RedditPostImporter
from shared.principal import AuthenticatedPrincipal, Principal, ProxyPrincipal
from shared.reddit.authorization import (
    RedditConnectionsAccessor,
    RedditSecret,
)
from shared.routing import ErrorResponse, HTTPStatus, PrincipalRouter, RequestContext
from shared.scheduler import PostScheduler
from shared.secret import get_secret, get_typed_secret
from shared.settings import SettingsAccessor
from shared.sqs import SqsAdapter
from shared.subreddits import SubredditManager
from shared.subscription import SubscriptionManager
from shared.teams import TeamManager
from shared.usage import UsageManager
from shared.user import (
    UserPool,
)
from shared.util import require


_STAGE = require("STAGE")
# TODO: Should not be public
IN_DEV_STAGE = _STAGE != "prod"
DOMAIN_NAME = require("DOMAIN_NAME")
_BASE_API_ENDPOINT = require("BASE_API_ENDPOINT")
_POST_TABLE_NAME = require("POST_TABLE_NAME")
_REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")
_REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
_SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
_USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
_CURSOR_ENC_KEY_NAME = require("CURSOR_ENC_KEY_NAME")
_USER_POOL_ID = require("USER_POOL_ID")
# TODO: Should not be public
PENDING_AUTHORIZATIONS_TABLE_NAME = require("PENDING_AUTHORIZATIONS_TABLE_NAME")
_IMPORT_REDDIT_POST_TABLE_NAME = require("IMPORT_REDDIT_POST_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_TEAM_TABLE_NAME = require("TEAM_TABLE_NAME")
_EVENT_TABLE_NAME = require("EVENT_TABLE_NAME")
_INDEXING_QUEUE_URL = require("INDEXING_QUEUE_URL")
_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")
_SUBREDDIT_MANAGEMENT_TABLE_NAME = require("SUBREDDIT_MANAGEMENT_TABLE_NAME")

logger = logging.getLogger(__name__)

user_pool = UserPool(_USER_POOL_ID)
_enc_key = get_secret(_CURSOR_ENC_KEY_NAME)["key"].encode("ascii")
_event_queue = SqsAdapter(_EVENT_QUEUE_URL)
_event_manager = EventManager(_event_queue, DynamoAdapter(_EVENT_TABLE_NAME))
_post_scheduler = PostScheduler(_POST_TABLE_NAME, _enc_key)
_reddit_secret = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_reddit_connections_accessor = RedditConnectionsAccessor(
    accounts_table_name=_REDDIT_ACCOUNTS_TABLE_NAME,
    base_api_endpoint=_BASE_API_ENDPOINT,
    authorization_table_name=PENDING_AUTHORIZATIONS_TABLE_NAME,
    reddit_secret=_reddit_secret,
)
_reddit_post_importer = RedditPostImporter(
    DynamoAdapter(_IMPORT_REDDIT_POST_TABLE_NAME)
)
_settings_accessor = SettingsAccessor(_REDDIT_ACCOUNTS_TABLE_NAME)
_subscription_manager = SubscriptionManager(_SUBSCRIPTION_TABLE_NAME)
_team_manager = TeamManager(
    _TEAM_TABLE_NAME,
    user_pool,
    _event_manager,
)
_usage_manager = UsageManager(_USAGE_TABLE_NAME)
_email_updater = EmailUpdater(
    PENDING_AUTHORIZATIONS_TABLE_NAME,
    user_pool,
    DOMAIN_NAME,
    EmailSender(DOMAIN_NAME),
    _event_manager,
)
_subreddit_rules_handler = SubredditRulesHandler(
    DynamoAdapter(_INDEX_TABLE_NAME), SqsAdapter(_INDEXING_QUEUE_URL)
)
_analytics_manager = AnalyticsManager(DynamoAdapter(_POST_TABLE_NAME))
_subreddit_manager = SubredditManager(
    DynamoAdapter(_SUBREDDIT_MANAGEMENT_TABLE_NAME), _subreddit_rules_handler
)


def get_controller(principal: Principal):
    if principal.entity_id.startswith("t"):
        return team_controller
    return user_controller


def get_enc_key():
    return _enc_key


def _build_authorized_user(context: RequestContext, auth_token: str):
    user = user_pool.get_user(auth_token)
    if not user:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found.")
    if user.can_spoof() and context.headers.get("x-spoof"):
        spoofed_user = user_pool.get_user_via_username(context.headers["x-spoof"])
        if not spoofed_user:
            raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found.")
        return spoofed_user, True
    return user, False


def _build_principal(context: RequestContext):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    user, spoofed = _build_authorized_user(context, auth_token)
    try:
        assumed_entity = context.headers["x-as"]
    except KeyError:
        assumed_entity = user.id

    if assumed_entity.startswith("t"):
        if not _team_manager.is_user_in_team(user.id, assumed_entity):
            # TODO: Make sure that entity_id is a UUID
            raise ErrorResponse(HTTPStatus.FORBIDDEN, "Access denied")
        # TODO: Check that a context is set, and that the user is associated with it
        context_id = context.headers.get("x-context")
        if context_id is None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing context in request")
    else:
        if assumed_entity != user.id:
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")
        context_id = "PERSONAL"

    if spoofed:
        return ProxyPrincipal(
            entity_id=assumed_entity, context_id=context_id, user=user, _spoofed=spoofed
        )

    return AuthenticatedPrincipal(
        entity_id=assumed_entity,
        context_id=context_id,
        user=user,
        _auth_token=auth_token,
    )


def _build_user_controller():
    return UserController(
        connections_accessor=_reddit_connections_accessor,
        settings_accessor=_settings_accessor,
        subscription_manager=_subscription_manager,
        post_scheduler=_post_scheduler,
        usage_manager=_usage_manager,
        importer=_reddit_post_importer,
        reddit_secret=_reddit_secret,
        event_manager=_event_manager,
        team_manager=_team_manager,
        email_updater=_email_updater,
        rules_handler=_subreddit_rules_handler,
        analytics_manager=_analytics_manager,
        subreddit_manager=_subreddit_manager,
        user_pool=user_pool,
    )


def _build_team_controller():
    return TeamController(
        connections_accessor=_reddit_connections_accessor,
        settings_accessor=_settings_accessor,
        subscription_manager=_subscription_manager,
        post_scheduler=_post_scheduler,
        usage_manager=_usage_manager,
        importer=_reddit_post_importer,
        reddit_secret=_reddit_secret,
        event_manager=_event_manager,
        team_manager=_team_manager,
        email_updater=_email_updater,
        rules_handler=_subreddit_rules_handler,
        analytics_manager=_analytics_manager,
        subreddit_manager=_subreddit_manager,
        user_pool=user_pool,
    )


def require_verified_email(
    function_to_wrap: Callable[[RequestContext, Principal], dict[str, Any]]
):
    @functools.wraps(function_to_wrap)
    def wrapper(context: RequestContext, principal: Principal):
        if not principal.user.email_verified:
            raise PermissionsError("You must verify your email address to do that.")
        return function_to_wrap(context, principal)

    return wrapper


user_controller = _build_user_controller()
team_controller = _build_team_controller()
router = PrincipalRouter[Principal](_build_principal, development=IN_DEV_STAGE)
