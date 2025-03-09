from http import HTTPStatus
import logging
from typing import Final, NotRequired, ReadOnly, TypedDict

from litestar import Request, delete, get, post, put

from api.model import SuccessResponse
from api.request import create_standalone_post, get_posts_request
from api.router import controller, get_principal
from shared.dynamo import LogicError
from shared.post_model import LifecycleStatus
from shared.reddit.high_level_scheduler import (
    AllPostsResult,
    PostWarnings,
    TimeslotInUseForAccountError,
)
from shared.reddit.post_model import UserVisibleRedditPost
from shared.routing import ErrorResponse, TypedErrorResponse, respond, success
from shared.tc import trycast
from shared.usage import LimitExceededError

logger: Final = logging.getLogger(__name__)


# TODO (WSGI): Add typings
@get("/reddit/posts")
async def get_posts(request: Request) -> SuccessResponse[AllPostsResult]:
    post_request = get_posts_request.validate_get_posts_request(request.query_params)
    principal: Final = get_principal(request)

    if isinstance(post_request, get_posts_request.SubsequentGetPostsRequest):
        payload = controller.get_all_posts_subsequent(principal, post_request.cursor)
    else:
        payload = controller.get_all_posts(
            principal,
            status=post_request.status,
            accounts=post_request.accounts,
            subreddits=post_request.subreddits,
            file_id=post_request.file_id,
            limit=25,
            order=post_request.order,
            date_range=post_request.range,
            no_page=post_request.all,
        )

    return SuccessResponse(data=payload)


class GetRedditPostResponse(TypedDict):
    post: UserVisibleRedditPost


@get("/reddit/post/{post_id:str}")
async def get_post(
    request: Request, post_id: str
) -> SuccessResponse[GetRedditPostResponse]:
    principal: Final = get_principal(request)
    post = controller.get_standalone_post(principal, post_id)

    if post is None:
        raise ErrorResponse(HTTPStatus.NOT_FOUND, "Specified post doesn't exist")

    return SuccessResponse(data={"post": post})


class _GetAccountFiltersRequest(TypedDict):
    status: ReadOnly[NotRequired[str]]


class AccountFilterResponse(TypedDict):
    accounts: list[str]


@get("/reddit/accounts")
async def get_account_filters(
    request: Request,
) -> SuccessResponse[AccountFilterResponse]:
    principal: Final = get_principal(request)
    params = trycast(_GetAccountFiltersRequest, request.query_params)
    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")
    if raw_status := params.get("status"):
        try:
            status = LifecycleStatus(raw_status)
        except ValueError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad status")
    else:
        status = None
    return SuccessResponse(
        data={"accounts": controller.get_account_filters(principal, status)}
    )


# @router.authorized_route("/reddit/posts", method=HttpMethod.POST)
@post("/reddit/post")
async def schedule_new_post(request: Request):
    principal: Final = get_principal(request)
    post_request = create_standalone_post.validate_standalone_post_request(
        await request.json()
    )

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


# @router.authorized_route("/reddit/drafts", method=HttpMethod.POST)
@post("/reddit/draft")
async def schedule_new_draft_post(request: Request):
    principal: Final = get_principal(request)
    # TODO: This won't work since data can be left blank
    post_request = create_standalone_post.validate_standalone_post_request(
        await request.json()
    )

    try:
        post = controller.schedule_draft_post(principal, post_request)
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"created": post})


# @router.authorized_route("/reddit/posts", method=HttpMethod.PUT)
@put("/reddit/post/{post_id:str}")
async def edit_scheduled_post(request: Request, post_id: str):
    principal: Final = get_principal(request)
    post_request = create_standalone_post.validate_standalone_post_request(
        await request.json()
    )

    try:
        post = controller.edit_standalone_post(
            principal,
            post_request,
            post_id,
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


# @router.authorized_route("/reddit/drafts", method=HttpMethod.PUT)
@put("/reddit/draft/{draft_id:str}")
async def edit_draft_post(request: Request, draft_id: str):
    principal: Final = get_principal(request)
    # TODO: This won't work since data can be left blank
    post_request = create_standalone_post.validate_standalone_post_request(
        await request.json()
    )

    try:
        post = controller.edit_draft_post(
            principal,
            post_request,
            draft_id,
        )
    except PostWarnings as e:
        return respond(
            HTTPStatus.UNPROCESSABLE_ENTITY,
            {"status": "partial", "type": "warnings", "warnings": e.warnings},
        )

    return success({"updated": post})


# @router.authorized_route("/reddit/posts", method=HttpMethod.DELETE)
@delete("/reddit/post/{post_id:str}")
async def delete_scheduled_post(request: Request, post_id: str):
    principal: Final = get_principal(request)

    try:
        controller.delete_scheduled_post(principal, post_id)
    except LogicError as e:
        raise ErrorResponse(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            "Internal error when attempting to delete post",
            e,
        )

    return success({"deleted": post_id})


@delete("/reddit/posts/all")
async def delete_all_scheduled_posts(request: Request):
    principal: Final = get_principal(request)
    controller.request_delete_all_scheduled_posts(principal)
    return respond(HTTPStatus.ACCEPTED, {"status": "enqueued"})


ROUTES = (
    get_posts,
    get_post,
    get_account_filters,
    schedule_new_post,
    schedule_new_draft_post,
    edit_scheduled_post,
    edit_draft_post,
    delete_scheduled_post,
    delete_all_scheduled_posts,
)
