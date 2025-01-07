from http import HTTPStatus
import logging
from typing import Final, ReadOnly, TypedDict

from api.controller.controller import Controller
from api.request import create_standalone_post, get_posts_request
from api.router import controller, router
from shared.dynamo import LogicError
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.reddit.high_level_scheduler import (
    PostWarnings,
    TimeslotInUseForAccountError,
)
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    TypedErrorResponse,
    respond,
    success,
)
from shared.tc import trycast
from shared.usage import LimitExceededError

logger: Final = logging.getLogger(__name__)


@router.authorized_route("/reddit/posts", method=HttpMethod.GET)
def get_posts(context: RequestContext, principal: Principal):
    try:
        post_id = context.query_params["id"]
    except KeyError:
        return _get_all_posts(principal, controller, context)
    else:
        return _get_single_post(principal, controller, post_id)


def _get_single_post(principal: Principal, controller: Controller, post_id: str):
    post = controller.get_standalone_post(principal, post_id)

    if post is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Specified post doesn't exist")

    return success({"post": post})


def _get_all_posts(
    principal: Principal, controller: Controller, context: RequestContext
):
    request = get_posts_request.validate_get_posts_request(context)

    if isinstance(request, get_posts_request.SubsequentGetPostsRequest):
        payload = controller.get_all_posts_subsequent(principal, request.cursor)
    else:
        payload = controller.get_all_posts(
            principal,
            status=request.status,
            accounts=request.accounts,
            subreddits=request.subreddits,
            file_id=request.file_id,
            limit=25,
            order=request.order,
            date_range=request.range,
            no_page=request.all,
        )

    return success(payload)


class _GetAccountFiltersRequest(TypedDict, total=False):
    status: ReadOnly[str]


@router.authorized_route("/reddit/accounts", method=HttpMethod.GET)
def get_account_filters(context: RequestContext, principal: Principal):
    request = trycast(_GetAccountFiltersRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")
    if raw_status := request.get("status"):
        try:
            status = LifecycleStatus(raw_status)
        except ValueError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad status")
    else:
        status = None
    return success({"accounts": controller.get_account_filters(principal, status)})


@router.authorized_route("/reddit/posts", method=HttpMethod.POST)
def schedule_new_post(context: RequestContext, principal: Principal):
    post_request = create_standalone_post.validate_standalone_post_request(context)

    try:
        post = controller.schedule_standalone_post(
            principal,
            post_request,
            use_guardrails=post_request.get("guardrails", True),
            bypass_warnings=post_request.get("bypass_warnings", False),
        )
    except LimitExceededError as e:
        raise TypedErrorResponse(
            HTTPStatus.FORBIDDEN,
            "post-limit-exceeded",
            {
                "date_range": {"start": e.period_start, "end": e.period_end},
                "limit": e.post_limit,
            },
        )
    except TimeslotInUseForAccountError as e:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "timeslot-in-use-for-account",
            {
                "account": e.account_name,
                "post_count": e.post_count,
            },
        )
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"created": post})


@router.authorized_route("/reddit/drafts", method=HttpMethod.POST)
def schedule_new_draft_post(context: RequestContext, principal: Principal):
    # TODO: This won't work since data can be left blank
    post_request = create_standalone_post.validate_standalone_post_request(context)

    try:
        post = controller.schedule_draft_post(principal, post_request)
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"created": post})


@router.authorized_route("/reddit/posts", method=HttpMethod.PUT)
def edit_scheduled_post(context: RequestContext, principal: Principal):
    post_request = create_standalone_post.validate_standalone_post_request(context)

    try:
        post = controller.edit_standalone_post(
            principal,
            post_request,
            context.query_params["id"],
            use_guardrails=post_request.get("guardrails", True),
            bypass_warnings=post_request.get("bypass_warnings", False),
        )
    except LimitExceededError as e:
        raise TypedErrorResponse(
            HTTPStatus.FORBIDDEN,
            "post-limit-exceeded",
            {
                "date_range": {"start": e.period_start, "end": e.period_end},
                "limit": e.post_limit,
            },
        )
    except TimeslotInUseForAccountError as e:
        raise TypedErrorResponse(
            HTTPStatus.BAD_REQUEST,
            "timeslot-in-use-for-account",
            {
                "account": e.account_name,
                "post_count": e.post_count,
            },
        )
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"updated": post})


@router.authorized_route("/reddit/drafts", method=HttpMethod.PUT)
def edit_draft_post(context: RequestContext, principal: Principal):
    # TODO: This won't work since data can be left blank
    post_request = create_standalone_post.validate_standalone_post_request(context)

    try:
        post = controller.edit_draft_post(
            principal,
            post_request,
            context.query_params["id"],
        )
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"updated": post})


@router.authorized_route("/reddit/posts", method=HttpMethod.DELETE)
def delete_scheduled_post(context: RequestContext, principal: Principal):
    try:
        post_id = context.body["id"]
    except KeyError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Request missing id field")

    try:
        controller.delete_scheduled_post(principal, post_id)
    except LogicError as e:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            e,
        )

    return success({"deleted": post_id})


@router.authorized_route("/reddit/posts/all", method=HttpMethod.DELETE)
def delete_all_scheduled_posts(_context: RequestContext, principal: Principal):
    controller.request_delete_all_scheduled_posts(principal)
    return respond(HTTPStatus.ACCEPTED, {"status": "enqueued"})
