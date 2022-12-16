from http import HTTPStatus

from api.controller import Controller
from api.request import create_standalone_post, get_posts_request
from api.router import get_controller, router
from shared.common_routing import require_verified_email
from shared.dynamo import LogicError
from shared.post_model import DynamoStandalonePost
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    respond,
    success,
)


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
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Specified post doesn't exist")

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
    request = get_posts_request.validate_get_posts_request(context)

    if isinstance(request, get_posts_request.SubsequentGetPostsRequest):
        payload = entity.get_all_posts_subsequent(principal, request.cursor)
    else:
        payload = entity.get_all_posts(
            principal,
            status=request.status,
            accounts=request.accounts,
            subreddits=request.subreddits,
            limit=25,
            order=request.order,
            range=request.range,
            all=request.all,
        )

    for post in payload["posts"]:
        post["id"] = encode_post_id(post)

    return respond(HTTPStatus.OK, payload)


@router.authorized_route("/reddit/posts", method=HttpMethod.POST)
@require_verified_email
def schedule_new_post(context: RequestContext, principal: Principal):
    post_request = create_standalone_post.validate_standalone_post_request(context)
    controller = get_controller(principal)

    post = controller.schedule_standalone_post(principal, post_request)

    return success({"created": encode_post_id(post)})


@router.authorized_route("/reddit/posts", method=HttpMethod.PUT)
@require_verified_email
def edit_scheduled_post(context: RequestContext, principal: Principal):
    try:
        full_post_id = decode_post_id(context.query_params["id"])
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    post_request = create_standalone_post.validate_standalone_post_request(context)

    controller = get_controller(principal)

    post = controller.edit_standalone_post(
        principal,
        post_request,
        full_post_id.split("_")[-1],
    )

    # ignore_warnings = request.get("ignore_warnings", False)

    # if not ignore_warnings:
    #     warnings = self._get_post_warnings(principal, full_post)
    #     return warnings

    return success({"updated": encode_post_id(post)})


@router.authorized_route("/reddit/posts", method=HttpMethod.DELETE)
@require_verified_email
def delete_scheduled_post(context: RequestContext, principal: Principal):
    try:
        content_uuid = context.body["id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing id field")

    try:
        full_post_id = decode_post_id(content_uuid)
    except Exception:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post ID")

    controller = get_controller(principal)

    try:
        controller.delete_scheduled_post(principal, full_post_id)
    except LogicError as e:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            e,
        )

    return success({"deleted": content_uuid})


@router.authorized_route("/reddit/posts/all", method=HttpMethod.DELETE)
@require_verified_email
def delete_all_scheduled_posts(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    controller.request_delete_all_scheduled_posts(principal)
    return respond(HTTPStatus.ACCEPTED, {"status": "enqueued"})


def encode_post_id(post: DynamoStandalonePost):
    prefix = _TYPE_TO_ENCODING_PREFIX[post["type"]]
    return f"{prefix}{post['id']}"


def decode_post_id(id: str):
    prefix, short_post_id = id[:1], id[1:]
    type_ = _ENCODING_PREFIX_TO_TYPE[prefix]
    return f"{type_}_{short_post_id}"


_TYPE_TO_ENCODING_PREFIX = {"standalone": "s"}

_ENCODING_PREFIX_TO_TYPE = {
    value: key for key, value in _TYPE_TO_ENCODING_PREFIX.items()
}
