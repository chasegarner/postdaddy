from hashlib import md5
from http import HTTPStatus
import logging
from typing import Any, Optional
import uuid

from .scheduler import PostScheduler
from shared.dynamo import LogicError
from shared.error import ErrorResponse
from shared.model import StandalonePost, StandalonePostContent
from shared.reddit.authorization import (
    RedditConnectionsAccessor,
    generate_reddit_connection_url,
    process_authorization_response,
)
from shared.routing import (
    RequestContext,
    respond,
    respond_with_error,
    run_router,
)
from shared.types import CreatePostRequest, LambdaApiGatewayEvent, LambdaContext
from shared.user import get_authorized_user, update_user_attributes, User
from shared.util import get_iso_time_string, require


APP_ID = require("APP_ID")
DEBUG = require("STAGE") == "beta"
DOMAIN_NAME = require("DOMAIN_NAME")
POST_TABLE_NAME = require("POST_TABLE_NAME")
UNAUTHORIZED_PATHS = frozenset(["/reddit/interactive/accept-connection"])

logger = logging.getLogger(__name__)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    return run_router(event, _build_authorized_user, ROUTES, DEBUG)


def _build_authorized_user(context: RequestContext):
    if context.path not in UNAUTHORIZED_PATHS:
        return get_authorized_user(APP_ID, context.cookies)
    else:
        return User("unauthorized", "unauthorized", "unauthorized", "unauthorized")


def redirect(new_url: str):
    return respond(HTTPStatus.FOUND, headers={"Location": new_url})


def get_posts(context: RequestContext, authorized_user: User):
    try:
        post_id = context.query_params["id"]
    except KeyError:
        return _get_all_posts(authorized_user, context.query_params)
    else:
        return _get_single_post(authorized_user, post_id)


def _get_single_post(authorized_user: User, post_id: str):
    the_scheduler = PostScheduler(POST_TABLE_NAME)
    response = the_scheduler.get_post(authorized_user.app_team_id, post_id)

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


def schedule_new_post(context: RequestContext, authorized_user: User):
    try:
        post = create_post_object_from_payload(context.body, authorized_user)
    except (TypeError, ValueError) as e:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "Bad POST arguments", exception=e, debug=DEBUG
        )

    results = post.validate_locally()
    if not results.succeeded:
        return respond_with_error(HTTPStatus.BAD_REQUEST, results.problems, debug=DEBUG)

    the_scheduler = PostScheduler(POST_TABLE_NAME)
    the_scheduler.schedule_post(post)

    return respond(HTTPStatus.OK)


def create_post_object_from_payload(request: CreatePostRequest, authorized_user: User):
    # {
    #     "as": "team-id",
    #     "scheduled-date": "",
    #     "content": {

    #     }
    # }
    payload = request["content"]
    return StandalonePost(
        app_id=authorized_user.app_id,
        team_id=authorized_user.id,
        contents=StandalonePostContent(
            account=payload.get("account"),
            title=payload.get("title"),
            content=payload.get("content"),
            link=payload.get("link"),
            subreddit=payload.get("subreddit"),
            send_replies_to_inbox=payload.get("send_replies_to_inbox"),
            nsfw=payload.get("nsfw"),
            spoilers=payload.get("spoilers"),
            original_content=payload.get("original_content"),
        ),
        date_created=get_iso_time_string(),
        created_by=authorized_user.id,
        date_updated=get_iso_time_string(),
        last_updated_by=authorized_user.id,
        scheduled_date=request["scheduled_date"],
    )


def delete_scheduled_post(context: RequestContext, authorized_user: User):
    try:
        content_uuid = context.body["id"]
    except KeyError:
        return respond_with_error(
            HTTPStatus.BAD_REQUEST, "Request missing id field", debug=DEBUG
        )

    the_scheduler = PostScheduler(POST_TABLE_NAME)
    try:
        the_scheduler.delete_post(authorized_user, StandalonePost.TYPE, content_uuid)
    except LogicError as e:
        respond_with_error(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            exception=e,
            debug=DEBUG,
        )

    return respond(HTTPStatus.OK)


def get_test(context: RequestContext, authorized_user: User):
    return respond(HTTPStatus.OK, body="Success!")


def get_available_reddit_accounts(context: RequestContext, authorized_user: User):
    accessor = RedditConnectionsAccessor()
    accounts = accessor.get_accounts(authorized_user.app_team_id)
    return respond(HTTPStatus.OK, body=accounts)


def get_context(context: RequestContext, authorized_user: User):
    accessor = RedditConnectionsAccessor()
    accounts = accessor.get_accounts(authorized_user.app_team_id)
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


def stage_reddit_connection(context: RequestContext, authorized_user: User):
    auth_id = generate_reddit_connection_url(
        DOMAIN_NAME, authorized_user.app_team_id, authorized_user.id
    )
    return respond(HTTPStatus.ACCEPTED, {"redirect_uri": auth_id})


def connect_reddit_account(context: RequestContext, authorized_user: User):
    if "state" not in context.query_params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing state")
    process_authorization_response(DOMAIN_NAME, context.query_params)
    return redirect(f"https://app.{DOMAIN_NAME}/settings/user")


def delete_reddit_account_connection(context: RequestContext, authorized_user: User):
    accessor = RedditConnectionsAccessor()
    accessor.delete_connection(authorized_user.app_team_id, context.body["account"])
    return respond(HTTPStatus.OK)


def update_account_information(context: RequestContext, authorized_user: User):
    attributes = {}
    if name := context.body.get("name"):
        attributes["name"] = name
    if email := context.body.get("email"):
        attributes["email"] = email
    update_user_attributes(authorized_user.auth_token, attributes)
    return respond(HTTPStatus.OK)


ROUTES = {
    "/reddit/posts": {
        "GET": get_posts,
        "POST": schedule_new_post,
        "DELETE": delete_scheduled_post,
    },
    "/reddit/test": {"GET": get_test},
    "/reddit/context/accounts": {"GET": get_available_reddit_accounts},
    "/context": {"GET": get_context},
    "/reddit/connect-account": {
        "POST": stage_reddit_connection,
    },
    # "/reddit/interactive/create-account": {"POST": sign_up_via_reddit},
    "/reddit/interactive/accept-connection": {"GET": connect_reddit_account},
    "/reddit/account": {"DELETE": delete_reddit_account_connection},
    "/user": {"PUT": update_account_information},
}
