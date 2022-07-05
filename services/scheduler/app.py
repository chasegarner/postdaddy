import functools
from http import HTTPStatus
import logging
from typing import Any, Callable, Optional, Union, cast

import pytz

from .request.create_standalone_post import (
    CreatePostRequest,
    create_standalone_post_from_request,
    LoadError,
    validate_standalone_post_request,
)
from .request.debug_request import validate_debug_request
from .request.get_posts_request import (
    SubsequentGetPostsRequest,
    validate_get_posts_request,
)
from .request.import_csv import (
    validate_accept_csv_import_results_request,
    validate_check_if_import_exists,
    validate_get_csv_import_results_request,
    validate_import_csv_data,
    InvalidCsvHeaderError,
    NotACsvFile,
)
from .request import teams_request
from shared.dynamo import LogicError
from shared.email import EmailSender, EmailUpdater
from shared.error import (
    ErrorResponse,
    PermissionsError,
    PreconditionError,
    ResourceNotFoundError,
)
from shared.extended_user import (
    ConnectedUser,
    Entity,
    RouteOptions,
    RoutingTable,
    run_principal_router,
    Team,
)
from shared.importer import RedditPostImporter
from shared.model import decode_post_id, encode_post_id
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    RedditSecret,
    TemporaryAuthorizationAdapter,
)
from shared.routing import (
    redirect_found,
    RequestContext,
    respond,
    respond_with_error,
    success,
)
from shared.scheduler import PostScheduler
from shared.secret import get_secret
from shared.settings import SettingsAccessor
from shared.sqs import SqsAdapter
from shared.subscription import SubscriptionManager
from shared.teams import TeamManager
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.usage import UsageManager
from shared.user import (
    get_authorized_user,
    get_spoofed_user,
    User,
    UserPool,
)
from shared.util import get_gravitar, is_none_or_empty_string, require


STAGE = require("STAGE")
IN_DEV_STAGE = STAGE == "dev"
DOMAIN_NAME = require("DOMAIN_NAME")
POST_TABLE_NAME = require("POST_TABLE_NAME")
REDDIT_ACCOUNTS_TABLE_NAME = require("REDDIT_ACCOUNTS_TABLE_NAME")
REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
REDDIT_SECRET = cast(RedditSecret, get_secret(REDDIT_SECRET_NAME))
SUBSCRIPTION_TABLE_NAME = require("SUBSCRIPTION_TABLE_NAME")
USAGE_TABLE_NAME = require("USAGE_TABLE_NAME")
CURSOR_ENC_KEY_NAME = require("CURSOR_ENC_KEY_NAME")
CURSOR_ENC_KEY = get_secret(CURSOR_ENC_KEY_NAME)["key"]
USER_POOL_ID = require("USER_POOL_ID")
PENDING_AUTHORIZATIONS_TABLE_NAME = require("PENDING_AUTHORIZATIONS_TABLE_NAME")
IMPORT_REDDIT_POST_TABLE_NAME = require("IMPORT_REDDIT_POST_TABLE_NAME")
EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
TEAM_TABLE_NAME = require("TEAM_TABLE_NAME")

logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    # TODO: Disambiguate the registered_user and entity differently per route
    # to make run_router generic
    return run_principal_router(
        event,
        _build_user,
        ROUTES,
        IN_DEV_STAGE,
    )


def _build_user(context: RequestContext):
    user = _build_authorized_user(context)
    return user, _build_entity_from_header(context, user)


def _enforce_user_entity(context: RequestContext):
    user = _build_authorized_user(context)
    entity = _build_entity(user.id, user, context.headers.get("x-context"))
    entity = cast(ConnectedUser, entity)
    return user, entity


def _build_authorized_user(context: RequestContext):
    user = get_authorized_user(context.cookies, USER_POOL_ID)
    if user.can_spoof() and context.headers.get("x-spoof"):
        if not user.user_pool:
            raise PreconditionError(
                "Should never hit this point with a user initialized via proxy"
            )
        try:
            return get_spoofed_user(user.user_pool, context.headers["x-spoof"])
        except ResourceNotFoundError:
            raise ErrorResponse(HTTPStatus.NOT_FOUND, "User not found.")
    return user


def _build_entity_from_header(context: RequestContext, user: User):
    try:
        assumed_entity = context.headers["x-as"]
    except KeyError:
        assumed_entity = user.id
    return _build_entity(assumed_entity, user, context.headers.get("x-context"))


def _build_entity(entity_id: str, user: User, context_id: Optional[str]):
    team = entity_id.startswith("t")

    event_queue = SqsAdapter(EVENT_QUEUE_URL)
    team_manager = TeamManager(
        TEAM_TABLE_NAME,
        user.user_pool if user.user_pool else UserPool(USER_POOL_ID),
        event_queue,
    )

    if team:
        if not team_manager.is_user_in_team(user.id, entity_id):
            # TODO: Make sure that entity_id is a UUID
            raise ErrorResponse(HTTPStatus.FORBIDDEN, "Access denied")
        # TODO: Check that a context is set, and that the user is associated with it
        if context_id is None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing context in request")
        return Team(
            entity_id,
            context_id,
            user,
            connections_accessor=RedditConnectionsAccessor(
                REDDIT_ACCOUNTS_TABLE_NAME,
                DOMAIN_NAME,
                PENDING_AUTHORIZATIONS_TABLE_NAME,
            ),
            settings_accessor=SettingsAccessor(REDDIT_ACCOUNTS_TABLE_NAME),
            subscription_manager=SubscriptionManager(SUBSCRIPTION_TABLE_NAME),
            post_scheduler=PostScheduler(POST_TABLE_NAME, CURSOR_ENC_KEY),
            usage_manager=UsageManager(USAGE_TABLE_NAME),
            importer=RedditPostImporter(IMPORT_REDDIT_POST_TABLE_NAME),
            reddit_secret=REDDIT_SECRET,
            event_queue_adapter=event_queue,
            team_manager=team_manager,
        )
    else:
        if entity_id != user.id:
            # TODO: For spoofing, enable my account to assume any user
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")
        return ConnectedUser(
            entity_id,
            None,
            user,
            connections_accessor=RedditConnectionsAccessor(
                REDDIT_ACCOUNTS_TABLE_NAME,
                DOMAIN_NAME,
                PENDING_AUTHORIZATIONS_TABLE_NAME,
            ),
            settings_accessor=SettingsAccessor(REDDIT_ACCOUNTS_TABLE_NAME),
            subscription_manager=SubscriptionManager(SUBSCRIPTION_TABLE_NAME),
            post_scheduler=PostScheduler(POST_TABLE_NAME, CURSOR_ENC_KEY),
            usage_manager=UsageManager(USAGE_TABLE_NAME),
            importer=RedditPostImporter(IMPORT_REDDIT_POST_TABLE_NAME),
            reddit_secret=REDDIT_SECRET,
            event_queue_adapter=event_queue,
            team_manager=team_manager,
        )


def require_verified_email(
    function_to_wrap: Callable[[Any, Any, User], dict[str, Any]]
):
    @functools.wraps(function_to_wrap)
    def wrapper(context: Any, entity: Any, user: User):
        if not user.email_verified:
            raise PermissionsError("You must verify your email address to do that.")
        return function_to_wrap(context, entity, user)

    return wrapper


def get_posts(context: RequestContext, entity: Entity, user: User):
    try:
        post_id = context.query_params["id"]
    except KeyError:
        return _get_all_posts(entity, context)
    else:
        return _get_single_post(entity, post_id)


def _get_single_post(entity: Entity, post_id: str):
    try:
        full_post_id = decode_post_id(post_id)
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    post = entity.get_standalone_post(full_post_id)

    if post is None:
        return respond_with_error(
            HTTPStatus.NOT_FOUND,
            "Specified post doesn't exist",
            show_exception=IN_DEV_STAGE,
        )

    user_facing_id = encode_post_id(post)

    return respond(
        HTTPStatus.OK,
        body={
            "contents": post["contents"],
            "scheduled_date": post["scheduled_date"],
            "account": post["account"],
            "id": user_facing_id,
            "lifecycle": post["lifecycle"],
            "failure_reason": post["failure_reason"],
            "deletion_options": post["deletion_options"],
        },
    )


def _get_all_posts(entity: Entity, context: RequestContext):
    get_posts_request = validate_get_posts_request(context)

    if isinstance(get_posts_request, SubsequentGetPostsRequest):
        payload = entity.get_all_posts_subsequent(get_posts_request.cursor)
    else:
        payload = entity.get_all_posts(
            status=get_posts_request.status,
            accounts=get_posts_request.accounts,
            subreddits=get_posts_request.subreddits,
            limit=25,
            order=get_posts_request.order,
            range=get_posts_request.range,
            all=get_posts_request.all,
        )

    for post in payload["posts"]:
        post["id"] = encode_post_id(post)

    return respond(HTTPStatus.OK, payload)


@require_verified_email
def schedule_new_post(request: CreatePostRequest, entity: Entity, user: User):
    try:
        post_stub = create_standalone_post_from_request(request, user)
    except LoadError as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, e.errors, show_exception=IN_DEV_STAGE
        )

    post = entity.schedule_standalone_post(post_stub)

    return respond(HTTPStatus.OK, {"created": encode_post_id(post)})


@require_verified_email
def edit_scheduled_post(context: RequestContext, entity: Entity, user: User):
    try:
        full_post_id = decode_post_id(context.query_params["id"])
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    request = validate_standalone_post_request(context)

    try:
        post_stub = create_standalone_post_from_request(request, user)
    except LoadError as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, e.errors, show_exception=IN_DEV_STAGE
        )

    post = entity.edit_standalone_post(
        post_stub,
        full_post_id.split("_")[-1],
    )

    return respond(HTTPStatus.OK, {"updated": encode_post_id(post)})


@require_verified_email
def delete_scheduled_post(context: RequestContext, entity: Entity, user: User):
    try:
        content_uuid = context.body["id"]
    except KeyError:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST,
            "Request missing id field",
            show_exception=IN_DEV_STAGE,
        )

    try:
        full_post_id = decode_post_id(content_uuid)
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    try:
        entity.delete_scheduled_post(full_post_id)
    except LogicError as e:
        respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            exception=e,
            show_exception=IN_DEV_STAGE,
        )

    return success({"deleted": content_uuid})


@require_verified_email
def delete_all_scheduled_posts(context: RequestContext, entity: Entity, user: User):
    entity.request_delete_all_scheduled_posts()
    return respond(HTTPStatus.ACCEPTED, {"status": "enqueued"})


def get_available_reddit_accounts(context: RequestContext, entity: Entity, user: User):
    accounts = entity.get_connected_reddit_accounts()
    return respond(HTTPStatus.OK, body=accounts)


def get_context(context: RequestContext, entity: Entity, user: User):
    accounts = entity.get_connected_reddit_accounts()
    associations = entity.get_memberships_and_invites(
        user.id if user.email_verified else user.email
    )
    body = {
        "email": user.email,
        "email_verified": user.email_verified,
        "username": user.id,
        "name": user.name,
        "profile_picture": get_gravitar(user.email),
        "teams": associations["memberships"],
        "invites": associations["invites"],
        "settings": entity.get_base_settings(),
        "current_plan_info": {
            "reddit_accounts": accounts,
            "plan_type": entity.subscription.type,
            "monthly_post_stats": entity.get_current_month_post_stats(),
            "reddit_account_connection_limit": entity.subscription.reddit_account_connection_limit,
            "post_failure_count": entity.get_failed_post_count(),
        },
    }
    if user.can_spoof():
        body["spoofer"] = True
    if user.spoofed:
        body["spoofed"] = True
    return respond(
        HTTPStatus.OK,
        body=body,
    )


@require_verified_email
def stage_reddit_connection(context: RequestContext, entity: Entity, user: User):
    redirect_url = entity.initiate_connect_reddit_account(user.id)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


def connect_reddit_account(response: AuthorizationResponse, entity: Entity, user: User):
    entity.connect_reddit_account(user.id, response)
    return redirect_found(f"https://app.{DOMAIN_NAME}/settings/accounts/reddit")


def _validate_reddit_response(context: RequestContext):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    return cast(AuthorizationResponse, context.query_params)


def _build_user_from_reddit_response(context: RequestContext):
    # Allow this cast because the type has already been checked
    response = cast(AuthorizationResponse, context.query_params)

    user_info = TemporaryAuthorizationAdapter(
        PENDING_AUTHORIZATIONS_TABLE_NAME
    ).get_user_for_record(response)
    if not user_info:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Connection request expired or not found"
        )
    user = User.from_id(user_info["user_id"])
    return user, _build_entity(user_info["principal_id"], user, "dummy")


def delete_reddit_account_connection(
    context: RequestContext, entity: Entity, user: User
):
    entity.delete_reddit_account_connection(context.body["account"])
    return respond(HTTPStatus.OK, {"deleted": context.body["account"]})


def update_account_information(context: RequestContext, entity: Entity, user: User):
    attributes: dict[str, str] = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    user.update_attributes(attributes)
    return success()


def update_account_settings(context: RequestContext, entity: Entity, user: User):
    new_settings = context.body
    if not isinstance(new_settings, dict):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    for name, value in new_settings.items():  # type: ignore
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int, str, bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, Union[str, int, bool]], new_settings)
    entity.update_base_settings(new_settings)
    return success()


def update_account_debug(context: RequestContext, entity: Entity, user: User):
    if STAGE == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    request = validate_debug_request(context, isinstance(entity, Team))
    if request.subscription is not None:
        entity.update_subscription_DEBUG(
            request.subscription, request.subscription_duration
        )
    return respond(HTTPStatus.OK)


def update_email_address(context: RequestContext, entity: Entity, user: User):
    if not user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        None,
    )
    updater.update_email_address(
        user.unprefixed_id,
        context.body["new_email"],
        user.email,
        previous_email_verified=user.email_verified,
    )
    return respond(HTTPStatus.OK)


def confirm_email_address(context: RequestContext, entity: Entity, user: User):
    if not user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    if "auth_id" not in context.body:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad email confirmation")
    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        entity._event_queue_adapter,
    )
    try:
        auth_id = context.body["auth_id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    result = updater.confirm_change_record(
        user.unprefixed_id, auth_id, user.email_verified
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return respond(HTTPStatus.OK)


def resend_confirmation_email(context: RequestContext, entity: Entity, user: User):
    if not user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        None,
    )
    if not user.email_verified:
        updater.resend_confirm_email_message(user.unprefixed_id, user.email)
    return respond(HTTPStatus.OK)


def update_password(context: RequestContext, entity: Entity, user: User):
    old_password = context.body.get("old_password")
    new_password = context.body.get("new_password")
    if not isinstance(old_password, str) or not isinstance(new_password, str):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing old and/or new password")
    if len(new_password) < 8 or len(old_password) < 8:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, "Password is less than minimum length"
        )
    user.update_password(
        context.body["old_password"],
        context.body["new_password"],
    )
    return success()


def get_subreddit_rules(context: RequestContext, entity: Entity, user: User):
    if is_none_or_empty_string(reddit_account_name := context.query_params["account"]):
        reddit_account_name = None
    if is_none_or_empty_string(subreddit_name := context.query_params["subreddit"]):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing subreddit name")

    rules = entity.get_subreddit_rules(subreddit_name, reddit_account_name)

    return respond(HTTPStatus.OK, rules)


def get_imported_posts(context: RequestContext, entity: Entity, user: User):
    request = validate_get_csv_import_results_request(context)

    if import_id := request.get("import_id"):
        result = entity.get_imported_posts(import_id)
    else:
        result = entity.get_open_import_sessions()

    return respond(HTTPStatus.OK, result)


def check_if_import_exists(context: RequestContext, entity: Entity, user: User):
    request = validate_check_if_import_exists(context)

    record = entity.get_import_record(request["checksum"])

    if record:
        return respond(
            HTTPStatus.OK,
            {
                "upload_date": record["upload_date"],
                "completed_date": record["completed_date"],
            },
        )

    return respond(HTTPStatus.NOT_FOUND)


def import_posts_from_csv(context: RequestContext, entity: Entity, user: User):
    # TODO: Rate-limit this call, especially because it can be abused.
    logger.warn(context.body)

    settings = entity.get_base_settings()
    timezone = settings["timezone"]

    if timezone is None:
        try:
            timezone = context.query_params["localzone"]
        except KeyError:
            raise ErrorResponse(
                HTTPStatus.BAD_REQUEST, "Timezone not found in the request"
            )
        try:
            pytz.timezone(timezone)
        except pytz.UnknownTimeZoneError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid local zone")

    import hashlib

    sum = hashlib.sha256(context.body.encode("utf-8")).hexdigest()

    try:
        import_results = validate_import_csv_data(context.body, timezone)
    except InvalidCsvHeaderError as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST,
            {"type": "csv", "missing": e.missing_keys, "unknown": e.unknown_keys},
            show_exception=IN_DEV_STAGE,
        )
    except NotACsvFile as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST,
            {
                "type": "badcsv",
            },
            show_exception=IN_DEV_STAGE,
        )

    entity.import_posts(sum, import_results)

    return respond(
        HTTPStatus.OK,
        {"import_id": sum},
    )


def accept_imported_posts(context: RequestContext, entity: Entity, user: User):
    request = validate_accept_csv_import_results_request(context)

    errors = entity.accept_imported_posts(
        request["import_id"], request["posts_to_accept"]
    )

    if errors:
        return respond(HTTPStatus.OK, {"errors": errors})

    return respond(HTTPStatus.OK)


def get_autoresponder_information(context: RequestContext, entity: Entity, user: User):
    return respond(
        HTTPStatus.OK,
        [
            {
                "account": "FredrickBear",
                "avatar": "https://i.redd.it/snoovatar/avatars/19e553f0-bef4-47a3-80b3-9c2d00c78ff8.png",
                "status_dm": True,
                "status_reply": False,
                "messages_sent": 32,
            }
        ],
    )


def update_autoresponder_settings(context: RequestContext, entity: Entity, user: User):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@require_verified_email
def create_team(context: RequestContext, user: ConnectedUser, user_attributes: User):
    request = teams_request.validate_create_team_request(context)
    team_id = user.create_team(request["name"], request["description"])
    return success({"created": team_id})


def update_team(context: RequestContext, user: ConnectedUser, user_attributes: User):
    request = teams_request.validate_update_team_request(context)
    team_info = user.update_team(
        request["team_id"], request["name"], request["description"]
    )
    return respond(HTTPStatus.OK, team_info)


def delete_team(context: RequestContext, user: ConnectedUser, user_attributes: User):
    request = teams_request.validate_delete_team_request(context)
    deleted_team_id = user.delete_team(request["team_id"])
    return success({"deleted": deleted_team_id})


@require_verified_email
def invite_users_to_team(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    request = teams_request.validate_invite_users_request(context)
    invited_users = user.invite_users_to_team(
        request["emails"], request["team_id"], request["contexts"]
    )
    return success({"invitees": invited_users})


def get_users_in_team(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    request = teams_request.validate_get_team_users_request(context)
    memberships = user.get_users_in_team(request["team_id"])
    return respond(HTTPStatus.OK, memberships)


def update_team_users(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


def delete_users_from_team(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    request = teams_request.validate_delete_team_users_request(context)
    deleted_users = user.delete_users_from_team(request["emails"], request["team_id"])
    return success({"deleted": deleted_users})


@require_verified_email
def accept_or_deny_invite(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    request = teams_request.validate_accept_deny_invite_request(context)
    team_id = request["team_id"]

    # TODO: Could use a DELETE request for deny.
    if request["choice"] == teams_request.Choice.ACCEPT:
        user.accept_team_invite(team_id)
    else:
        user.deny_team_invite(team_id)

    return success()


@require_verified_email
def get_team_invites_for_user(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


def remove_self_from_team(
    context: RequestContext, user: ConnectedUser, user_attributes: User
):
    request = teams_request.validate_leave_team_request(context)
    user.leave_team(request["team_id"])
    return success()


def _as_user(callable: Callable[[RequestContext, ConnectedUser, User], dict[str, Any]]):
    return RouteOptions(callable, lambda x: x, _enforce_user_entity)  # type: ignore


# TODO: Update this table to break down routes into nested path mapping rather
# than a flat model. This will enable support for path parameters.
ROUTES: RoutingTable = {
    "/reddit/posts": {
        "GET": get_posts,
        "POST": RouteOptions(
            schedule_new_post, validate_standalone_post_request, _build_user
        ),
        "PUT": edit_scheduled_post,
        "DELETE": delete_scheduled_post,
    },
    "/reddit/posts/all": {
        "DELETE": delete_all_scheduled_posts,
    },
    "/reddit/posts/import": {
        "GET": get_imported_posts,
        "PUT": check_if_import_exists,
        "POST": import_posts_from_csv,
    },
    "/reddit/posts/import/accept": {"POST": accept_imported_posts},
    "/reddit/context/accounts": {"GET": get_available_reddit_accounts},
    "/context": {"GET": get_context},
    "/reddit/connect-account": {
        "POST": stage_reddit_connection,
    },
    "/reddit/subreddit/rules": {
        "GET": get_subreddit_rules,
    },
    # "/reddit/interactive/create-account": {"POST": sign_up_via_reddit},
    "/reddit/interactive/accept-connection": {
        "GET": RouteOptions(
            connect_reddit_account,
            _validate_reddit_response,
            _build_user_from_reddit_response,
        )
    },
    "/reddit/account": {"DELETE": delete_reddit_account_connection},
    "/reddit/autoresponder": {
        "GET": get_autoresponder_information,
        "PUT": update_autoresponder_settings,
    },
    "/user": {"PUT": update_account_information},
    "/user/password/update": {"POST": update_password},
    "/user/email/update": {"PUT": update_email_address},
    "/user/email/confirm": {"POST": confirm_email_address},
    "/user/email/resend-verify": {"POST": resend_confirmation_email},
    "/team": {
        "POST": _as_user(create_team),
        "PUT": _as_user(update_team),
        "DELETE": _as_user(delete_team),
    },
    "/team/users": {
        "GET": _as_user(get_users_in_team),
        "PUT": _as_user(update_team_users),
        "DELETE": _as_user(delete_users_from_team),
    },
    "/teams/invite": {
        "GET": _as_user(get_team_invites_for_user),
        "PUT": _as_user(accept_or_deny_invite),
        "POST": _as_user(invite_users_to_team),
    },
    "/team/membership": {"DELETE": _as_user(remove_self_from_team)},
    "/settings": {"PUT": update_account_settings},
    "/debug": {"PUT": update_account_debug},
}
