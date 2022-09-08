import functools
from http import HTTPStatus
import logging
from typing import Any, Callable, Union, cast

import pytz

from .controller import Controller, TeamController, UserController
from .request.create_standalone_post import (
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
from shared.importer import RedditPostImporter
from shared.model import decode_post_id, encode_post_id
from shared.principal import Principal
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    RedditSecret,
    TemporaryAuthorizationAdapter,
)
from shared.routing import (
    HttpMethod,
    PrincipalRouter,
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


def _build_principal(context: RequestContext):
    user = _build_authorized_user(context)
    try:
        assumed_entity = context.headers["x-as"]
    except KeyError:
        assumed_entity = user.id

    if assumed_entity.startswith("t"):
        if not team_manager.is_user_in_team(user.id, assumed_entity):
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

    return Principal(assumed_entity, user, context_id)


event_queue = SqsAdapter(EVENT_QUEUE_URL)
team_manager = TeamManager(
    TEAM_TABLE_NAME,
    UserPool(USER_POOL_ID),
    event_queue,
)


def _build_user_controller():
    return UserController(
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


def _build_team_controller():
    return TeamController(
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


user_controller = _build_user_controller()
team_controller = _build_team_controller()
router = PrincipalRouter[Principal](_build_principal, development=True)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


def get_controller(principal: Principal):
    if principal.entity_id.startswith("t"):
        return team_controller
    return user_controller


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
    return Principal(user_info["principal_id"], user, "dummy")


def require_verified_email(
    function_to_wrap: Callable[[RequestContext, Principal], dict[str, Any]]
):
    @functools.wraps(function_to_wrap)
    def wrapper(context: RequestContext, principal: Principal):
        if not principal.user.email_verified:
            raise PermissionsError("You must verify your email address to do that.")
        return function_to_wrap(context, principal)

    return wrapper


@router.authorized_route("/reddit/posts", method=HttpMethod.GET)
def get_posts(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    try:
        post_id = context.query_params["id"]
    except KeyError:
        return _get_all_posts(principal, controller, context)
    else:
        return _get_single_post(principal, controller, post_id)


def _get_single_post(principal: Principal, controller: Controller, post_id: str):
    try:
        full_post_id = decode_post_id(post_id)
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    post = controller.get_standalone_post(principal, full_post_id)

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


def _get_all_posts(principal: Principal, entity: Controller, context: RequestContext):
    get_posts_request = validate_get_posts_request(context)

    if isinstance(get_posts_request, SubsequentGetPostsRequest):
        payload = entity.get_all_posts_subsequent(principal, get_posts_request.cursor)
    else:
        payload = entity.get_all_posts(
            principal,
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
@router.authorized_route("/reddit/post", method=HttpMethod.POST)
def schedule_new_post(context: RequestContext, principal: Principal):
    request = validate_standalone_post_request(context)
    controller = get_controller(principal)
    try:
        post_stub = create_standalone_post_from_request(request)
    except LoadError as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, e.errors, show_exception=IN_DEV_STAGE
        )

    post = controller.schedule_standalone_post(principal, post_stub)

    return respond(HTTPStatus.OK, {"created": encode_post_id(post)})


@require_verified_email
@router.authorized_route("/reddit/posts", method=HttpMethod.PUT)
def edit_scheduled_post(context: RequestContext, principal: Principal):
    try:
        full_post_id = decode_post_id(context.query_params["id"])
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    request = validate_standalone_post_request(context)

    try:
        post_stub = create_standalone_post_from_request(request)
    except LoadError as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, e.errors, show_exception=IN_DEV_STAGE
        )

    controller = get_controller(principal)

    post = controller.edit_standalone_post(
        principal,
        post_stub,
        full_post_id.split("_")[-1],
    )

    return respond(HTTPStatus.OK, {"updated": encode_post_id(post)})


@require_verified_email
@router.authorized_route("/reddit/posts", method=HttpMethod.DELETE)
def delete_scheduled_post(context: RequestContext, principal: Principal):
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

    controller = get_controller(principal)

    try:
        controller.delete_scheduled_post(principal, full_post_id)
    except LogicError as e:
        respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            exception=e,
            show_exception=IN_DEV_STAGE,
        )

    return success({"deleted": content_uuid})


@require_verified_email
@router.authorized_route("/reddit/posts/all", method=HttpMethod.DELETE)
def delete_all_scheduled_posts(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    controller.request_delete_all_scheduled_posts(principal)
    return respond(HTTPStatus.ACCEPTED, {"status": "enqueued"})


@router.authorized_route("/reddit/context/accounts", method=HttpMethod.GET)
def get_available_reddit_accounts(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    accounts = controller.get_connected_reddit_accounts(principal)
    return respond(HTTPStatus.OK, body=accounts)


@router.authorized_route("/context", method=HttpMethod.GET)
def get_context(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    accounts = controller.get_connected_reddit_accounts(principal)
    associations = controller.get_memberships_and_invites(
        principal,
        principal.user_id if principal.user.email_verified else principal.user.email,
    )
    body = {
        "email": principal.user.email,
        "email_verified": principal.user.email_verified,
        "username": principal.user_id,
        "name": principal.user.name,
        "profile_picture": get_gravitar(principal.user.email),
        "teams": associations["memberships"],
        "invites": associations["invites"],
        "settings": controller.get_base_settings(principal),
        "current_plan_info": {
            "reddit_accounts": accounts,
            "plan_type": controller.subscription(principal).type,
            "monthly_post_stats": controller.get_current_month_post_stats(principal),
            "reddit_account_connection_limit": controller.subscription(
                principal
            ).reddit_account_connection_limit,
            "post_failure_count": controller.get_failed_post_count(principal),
        },
    }
    if principal.user.can_spoof():
        body["spoofer"] = True
    if principal.user.spoofed:
        body["spoofed"] = True
    return respond(
        HTTPStatus.OK,
        body=body,
    )


@require_verified_email
@router.authorized_route("/reddit/connect-account", method=HttpMethod.POST)
def stage_reddit_connection(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    redirect_url = controller.initiate_connect_reddit_account(principal)
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": redirect_url})


@router.authorized_route(
    "/reddit/interactive/accept-connection",
    method=HttpMethod.GET,
    principal_builder=_build_user_from_reddit_response,
)
def connect_reddit_account(context: RequestContext, principal: Principal):
    response = _validate_reddit_response(context)
    controller = get_controller(principal)
    controller.connect_reddit_account(principal, response)
    return redirect_found(f"https://app.{DOMAIN_NAME}/settings/accounts/reddit")


def _validate_reddit_response(context: RequestContext):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    return cast(AuthorizationResponse, context.query_params)


@router.authorized_route("/reddit/account", method=HttpMethod.DELETE)
def delete_reddit_account_connection(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    controller.delete_reddit_account_connection(principal, context.body["account"])
    return respond(HTTPStatus.OK, {"deleted": context.body["account"]})


@router.authorized_route("/user", method=HttpMethod.PUT)
def update_account_information(context: RequestContext, principal: Principal):
    attributes: dict[str, str] = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    principal.user.update_attributes(attributes)
    return success()


@router.authorized_route("/settings", method=HttpMethod.PUT)
def update_account_settings(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    new_settings = context.body
    if not isinstance(new_settings, dict):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    for name, value in new_settings.items():  # type: ignore
        if not isinstance(name, str):
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
        if not isinstance(value, (int, str, bool)) and value is not None:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid format")
    new_settings = cast(dict[str, Union[str, int, bool]], new_settings)
    controller.update_base_settings(principal, new_settings)
    return success()


@router.authorized_route("/debug", method=HttpMethod.PUT)
def update_account_debug(context: RequestContext, principal: Principal):
    if STAGE == "prod":
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "")
    controller = get_controller(principal)
    request = validate_debug_request(context, isinstance(controller, TeamController))
    if request.subscription is not None:
        controller.update_subscription_DEBUG(
            principal, request.subscription, request.subscription_duration
        )
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/update", method=HttpMethod.PUT)
def update_email_address(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        principal.user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        None,
    )
    updater.update_email_address(
        principal.user.unprefixed_id,
        context.body["new_email"],
        principal.user.email,
        previous_email_verified=principal.user.email_verified,
    )
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/confirm", method=HttpMethod.POST)
def confirm_email_address(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    if "auth_id" not in context.body:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad email confirmation")
    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        principal.user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        user_controller._event_queue_adapter,
    )
    try:
        auth_id = context.body["auth_id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    result = updater.confirm_change_record(
        principal.user.unprefixed_id, auth_id, principal.user.email_verified
    )
    if not result:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Invalid email update")
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/email/resend-verify", method=HttpMethod.POST)
def resend_confirmation_email(context: RequestContext, principal: Principal):
    if not principal.user.user_pool:
        raise PreconditionError(
            "Should never hit this point with a user initialized via proxy"
        )

    updater = EmailUpdater(
        PENDING_AUTHORIZATIONS_TABLE_NAME,
        principal.user.user_pool,
        DOMAIN_NAME,
        EmailSender(DOMAIN_NAME),
        None,
    )
    if not principal.user.email_verified:
        updater.resend_confirm_email_message(
            principal.user.unprefixed_id, principal.user.email
        )
    return respond(HTTPStatus.OK)


@router.authorized_route("/user/password/update", method=HttpMethod.POST)
def update_password(context: RequestContext, principal: Principal):
    old_password = context.body.get("old_password")
    new_password = context.body.get("new_password")
    if not isinstance(old_password, str) or not isinstance(new_password, str):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing old and/or new password")
    if len(new_password) < 8 or len(old_password) < 8:
        raise ErrorResponse(
            HTTPStatus.BAD_REQUEST, "Password is less than minimum length"
        )
    principal.user.update_password(
        context.body["old_password"],
        context.body["new_password"],
    )
    return success()


@router.authorized_route("/reddit/subreddit/rules", method=HttpMethod.GET)
def get_subreddit_rules(context: RequestContext, principal: Principal):
    if is_none_or_empty_string(reddit_account_name := context.query_params["account"]):
        reddit_account_name = None
    if is_none_or_empty_string(subreddit_name := context.query_params["subreddit"]):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing subreddit name")

    controller = get_controller(principal)

    rules = controller.get_subreddit_rules(
        principal, subreddit_name, reddit_account_name
    )

    return respond(HTTPStatus.OK, rules)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.GET)
def get_imported_posts(context: RequestContext, principal: Principal):
    request = validate_get_csv_import_results_request(context)
    controller = get_controller(principal)

    if import_id := request.get("import_id"):
        result = controller.get_imported_posts(principal, import_id)
    else:
        result = controller.get_open_import_sessions(principal)

    return respond(HTTPStatus.OK, result)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.PUT)
def check_if_import_exists(context: RequestContext, principal: Principal):
    request = validate_check_if_import_exists(context)
    controller = get_controller(principal)

    record = controller.get_import_record(principal, request["checksum"])

    if record:
        return respond(
            HTTPStatus.OK,
            {
                "upload_date": record["upload_date"],
                "completed_date": record["completed_date"],
            },
        )

    return respond(HTTPStatus.NOT_FOUND)


@router.authorized_route("/reddit/posts/import", method=HttpMethod.POST)
def import_posts_from_csv(context: RequestContext, principal: Principal):
    # TODO: Rate-limit this call, especially because it can be abused.
    logger.warn(context.body)

    controller = get_controller(principal)

    settings = controller.get_base_settings(principal)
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

    controller.import_posts(principal, sum, import_results)

    return respond(
        HTTPStatus.OK,
        {"import_id": sum},
    )


@router.authorized_route("/reddit/posts/import/accept", method=HttpMethod.POST)
def accept_imported_posts(context: RequestContext, principal: Principal):
    request = validate_accept_csv_import_results_request(context)

    controller = get_controller(principal)

    errors = controller.accept_imported_posts(
        principal, request["import_id"], request["posts_to_accept"]
    )

    if errors:
        return respond(HTTPStatus.OK, {"errors": errors})

    return respond(HTTPStatus.OK)


@router.authorized_route("/reddit/autoresponder", method=HttpMethod.GET)
def get_autoresponder_information(context: RequestContext, principal: Principal):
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


@router.authorized_route("/reddit/autoresponder", method=HttpMethod.PUT)
def update_autoresponder_settings(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@require_verified_email
@router.authorized_route("/team", method=HttpMethod.POST)
def create_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_create_team_request(context)
    team_id = user_controller.create_team(
        principal, request["name"], request["description"]
    )
    return success({"created": team_id})


@router.authorized_route("/team", method=HttpMethod.PUT)
def update_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_update_team_request(context)
    team_info = user_controller.update_team(
        principal, request["team_id"], request["name"], request["description"]
    )
    return respond(HTTPStatus.OK, team_info)


@router.authorized_route("/team", method=HttpMethod.DELETE)
def delete_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_request(context)
    deleted_team_id = user_controller.delete_team(principal, request["team_id"])
    return success({"deleted": deleted_team_id})


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.POST)
def invite_users_to_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_invite_users_request(context)
    invited_users = user_controller.invite_users_to_team(
        principal, request["emails"], request["team_id"], request["contexts"]
    )
    return success({"invitees": invited_users})


@router.authorized_route("/team/users", method=HttpMethod.GET)
def get_users_in_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_get_team_users_request(context)
    memberships = user_controller.get_users_in_team(principal, request["team_id"])
    return respond(HTTPStatus.OK, memberships)


@router.authorized_route("/team/users", method=HttpMethod.PUT)
def update_team_users(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@router.authorized_route("/team/users", method=HttpMethod.DELETE)
def delete_users_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_delete_team_users_request(context)
    deleted_users = user_controller.delete_users_from_team(
        principal, request["emails"], request["team_id"]
    )
    return success({"deleted": deleted_users})


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.PUT)
def accept_or_deny_invite(context: RequestContext, principal: Principal):
    request = teams_request.validate_accept_deny_invite_request(context)
    team_id = request["team_id"]

    # TODO: Could use a DELETE request for deny.
    if request["choice"] == teams_request.Choice.ACCEPT:
        user_controller.accept_team_invite(principal, team_id)
    else:
        user_controller.deny_team_invite(principal, team_id)

    return success()


@require_verified_email
@router.authorized_route("/teams/invite", method=HttpMethod.GET)
def get_team_invites_for_user(context: RequestContext, principal: Principal):
    return respond(HTTPStatus.NOT_IMPLEMENTED)


@router.authorized_route("/team/membership", method=HttpMethod.DELETE)
def remove_self_from_team(context: RequestContext, principal: Principal):
    request = teams_request.validate_leave_team_request(context)
    user_controller.leave_team(principal, request["team_id"])
    return success()
