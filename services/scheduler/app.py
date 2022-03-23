from hashlib import md5
from http import HTTPStatus
import logging
from typing import Any, Optional, cast
import uuid

from .scheduler import PostScheduler
from .request.create_standalone_post import (
    create_standalone_post_from_request,
    LoadError,
)
from shared.dynamo import LogicError
from shared.error import ErrorResponse
from shared.extended_user import (
    ConnectedUser,
    Entity,
    RouteOptions,
    RoutingTable,
    run_principal_router,
    Team,
)
from shared.reddit.authorization import (
    AuthorizationResponse,
    RedditConnectionsAccessor,
    generate_reddit_connection_url,
    TemporaryAuthorizationAdapter,
)
from shared.routing import (
    redirect_found,
    RequestContext,
    respond,
    respond_with_error,
)
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import get_authorized_user, update_user_attributes, User
from shared.util import require


APP_ID = require("APP_ID")
DEBUG = require("STAGE") == "beta"
DOMAIN_NAME = require("DOMAIN_NAME")
POST_TABLE_NAME = require("POST_TABLE_NAME")
UNAUTHORIZED_PATHS = frozenset(["/reddit/interactive/accept-connection"])

logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    # TODO: Disambiguate the registered_user and entity differently per route
    # to make run_router generic
    return run_principal_router(
        event,
        _build_user,
        ROUTES,
        DEBUG,
    )


def _build_user(context: RequestContext):
    user = _build_authorized_user(context)
    return user, _build_entity_from_header(context, user)


def _build_authorized_user(context: RequestContext):
    if context.path not in UNAUTHORIZED_PATHS:
        return get_authorized_user(APP_ID, context.cookies)
    else:
        return User("unauthorized", "unauthorized", "unauthorized", "unauthorized")


def _build_entity_from_header(context: RequestContext, user: User):
    try:
        entity = context.headers["x-as"]
    except KeyError:
        entity = user.app_team_id
    return _build_entity(entity, user)


def _build_entity(entity_id: str, user: User):
    team = entity_id.startswith("t")

    if team:
        # check that user has access to the associated team
        return Team(
            entity_id,
            connections_accessor=RedditConnectionsAccessor(DOMAIN_NAME),
            post_scheduler=PostScheduler(POST_TABLE_NAME),
        )
    else:
        if entity_id != user.app_team_id:
            # TODO: For spoofing, enable my account to assume any user
            raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Access denied")
        return ConnectedUser(
            entity_id,
            connections_accessor=RedditConnectionsAccessor(DOMAIN_NAME),
            post_scheduler=PostScheduler(POST_TABLE_NAME),
        )


def get_posts(context: RequestContext, entity: Entity, authorized_user: User):
    try:
        post_id = context.query_params["id"]
    except KeyError:
        return _get_all_posts(authorized_user, context.query_params)
    else:
        return _get_single_post(entity, post_id)


def _get_single_post(entity: Entity, post_id: str):
    response = entity.get_standalone_post(post_id)

    if response is None:
        return respond_with_error(
            HTTPStatus.NOT_FOUND, "Specified post doesn't exist", debug=DEBUG
        )

    return respond(
        HTTPStatus.OK,
        body={"contents": response["Contents"], "id": response["composite_key"]},
    )


def _get_all_posts(authorized_user: User, query_params: dict[str, str]):
    last_post_id = query_params.get("last")

    if last_post_id and not _is_valid_uuid(last_post_id):
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "Pagination continuation is invalid", debug=DEBUG
        )

    the_scheduler = PostScheduler(POST_TABLE_NAME)
    if last_post_id:
        last_key = {
            "app_team_id": authorized_user.app_id,
            "composite_key": last_post_id,
        }
    else:
        last_key = None
    if target_accounts := query_params.get("accounts"):
        target_accounts = target_accounts.split(",")
        accounts = target_accounts
    else:
        accounts = []
    response = the_scheduler.get_posts(
        authorized_user.app_team_id,
        status=query_params.get("status"),
        accounts=accounts,
        limit=20,
        last_key=last_key,
    )
    posts = _trim_posts(response["Items"])
    payload: dict[str, Any] = {
        "posts": posts,
    }
    if last := response.get("LastEvaluatedKey"):
        last = last["composite_key"].rpartition("_")[2]  # type: ignore
        payload["last"] = last

    return respond(HTTPStatus.OK, payload)


def _trim_posts(posts: list[dict[str, Any]]):
    return [_trim_post(post) for post in posts]


def _trim_post(post: dict[str, Any]):
    return {
        "id": post["id"],
        "scheduled_date": post["scheduled_date"],
        "status": post["status"],
        "date_created": post["date_created"],
        "date_updated": post["date_updated"],
        **post["contents"],
    }


def _is_valid_uuid(value: Optional[str]):
    try:
        uuid.UUID(value, version=4)
    except:
        return False
    return True


def schedule_new_post(context: RequestContext, entity: Entity, authorized_user: User):
    try:
        post = create_standalone_post_from_request(context.body, authorized_user)
    except LoadError as e:
        return respond_with_error(HTTPStatus.BAD_REQUEST, e.errors, debug=DEBUG)

    entity.schedule_standalone_post(post)

    return respond(HTTPStatus.OK)


def delete_scheduled_post(
    context: RequestContext, entity: Entity, authorized_user: User
):
    try:
        content_uuid = context.body["id"]
    except KeyError:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "Request missing id field", debug=DEBUG
        )

    try:
        entity.delete_scheduled_post(content_uuid)
    except LogicError as e:
        respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            exception=e,
            debug=DEBUG,
        )

    return respond(HTTPStatus.OK)


def get_available_reddit_accounts(
    context: RequestContext, entity: Entity, authorized_user: User
):
    accounts = entity.get_connected_reddit_accounts()
    return respond(HTTPStatus.OK, body=accounts)


def get_context(context: RequestContext, entity: Entity, authorized_user: User):
    accounts = entity.get_connected_reddit_accounts()
    teams = [
        {"name": "Big Marketing Firm", "id": str(uuid.uuid4())},
        {"name": "128 Technology", "id": str(uuid.uuid4())},
    ]
    # teams = []
    gravitar_hash = md5(authorized_user.email.lower().encode("utf-8")).hexdigest()
    return respond(
        HTTPStatus.OK,
        body={
            "email": authorized_user.email,
            "username": authorized_user.id,
            "name": authorized_user.name,
            "reddit_accounts": accounts,
            "teams": teams,
            "plan_name": "God Mode"
            if authorized_user.email == "chase@garner.red"
            else "Free Plan",
            "profile_picture": f"https://www.gravatar.com/avatar/{gravitar_hash}?d=404&s=200",
        },
    )


def stage_reddit_connection(
    context: RequestContext, entity: Entity, authorized_user: User
):
    # def stage_reddit_connection(context: RequestContext, entity: Entity, subscription: Subscription)
    auth_id = generate_reddit_connection_url(
        DOMAIN_NAME, authorized_user.app_team_id, authorized_user.id
    )
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": auth_id})


def connect_reddit_account(
    context: RequestContext, entity: Entity, authorized_user: User
):
    entity.connect_reddit_account(
        authorized_user.app_team_id, cast(AuthorizationResponse, context.query_params)
    )
    return redirect_found(f"https://app.{DOMAIN_NAME}/settings/user")


def _build_user_from_reddit_response(context: RequestContext):
    # TODO: Build a validator for the response so it can be safely casted
    # to AuthorizationResponse
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state parameter")
    casted_response = cast(AuthorizationResponse, context.query_params)
    user_info = TemporaryAuthorizationAdapter().get_user_for_record(casted_response)
    if not user_info:
        raise ErrorResponse(
            HTTPStatus.NOT_FOUND, "Connection request expired or not found"
        )
    user = User.from_id(user_info["user_id"])
    return user, _build_entity(user_info["app_team_id"], user)


def delete_reddit_account_connection(
    context: RequestContext, entity: Entity, authorized_user: User
):
    entity.delete_reddit_account_connection(context.body["account"])
    return respond(HTTPStatus.OK)


def update_account_information(
    context: RequestContext, entity: Entity, authorized_user: User
):
    attributes = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    if email := context.body.get("email"):
        attributes["email"] = email
    update_user_attributes(authorized_user.auth_token, attributes)
    return respond(HTTPStatus.OK)


ROUTES: RoutingTable = {
    "/reddit/posts": {
        "GET": get_posts,
        "POST": schedule_new_post,
        "DELETE": delete_scheduled_post,
    },
    "/reddit/context/accounts": {"GET": get_available_reddit_accounts},
    "/context": {"GET": get_context},
    "/reddit/connect-account": {
        "POST": stage_reddit_connection,
    },
    # "/reddit/interactive/create-account": {"POST": sign_up_via_reddit},
    "/reddit/interactive/accept-connection": {
        "GET": RouteOptions(connect_reddit_account, _build_user_from_reddit_response)
    },
    "/reddit/account": {"DELETE": delete_reddit_account_connection},
    "/user": {"PUT": update_account_information},
}


PRINCIPAL_ROUTES = {}
