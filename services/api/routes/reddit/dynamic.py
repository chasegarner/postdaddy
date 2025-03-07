# Rules and flair, real-time loaded stuff...
from http import HTTPStatus
from typing import Any, Final, NotRequired, ReadOnly, TypedDict

from litestar import MediaType, Request, Response, get, post
from msgspec import Struct

from api.router import controller, get_principal
from api.warnings_pipeline import BulkPost
from shared.routing import ErrorResponse, TypedErrorResponse, success
from shared.tc import trycast
from shared.util import is_none_or_empty_string


# @router.authorized_route("/reddit/subreddit/rules", method=HttpMethod.GET)
@get("/reddit/subreddit/rules")
async def get_subreddit_rules(request: Request):
    principal: Final = get_principal(request)
    subreddit_name, reddit_account_name = _get_params(request)

    rules = controller.get_subreddit_metadata(
        principal, subreddit_name, reddit_account_name
    )

    if rules["code"]:
        return success({"available": False, "code": rules["code"]})

    response: dict[str, Any] = {"available": True, "rules": rules["rules"]}

    if rules["attributes"]:
        response["display_name"] = rules["attributes"]["display_name"]

    return success(response)


class GetLinkFlairRequest(TypedDict):
    account: ReadOnly[str]
    subreddit: ReadOnly[str]


# @router.authorized_route("/reddit/subreddit/link-flair", method=HttpMethod.GET)
@get("/reddit/subreddit/link-flair")
async def get_link_flair(request: Request):
    principal: Final = get_principal(request)
    subreddit_name, account_name = _get_params(request)

    flair = controller.get_subreddit_link_flair(principal, subreddit_name, account_name)

    if flair is None:
        raise TypedErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "unavailable")

    return success({"flair": flair})


def _get_params(context: Request):
    if is_none_or_empty_string(reddit_account_name := context.query_params["account"]):
        reddit_account_name = None
    if is_none_or_empty_string(subreddit_name := context.query_params["subreddit"]):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing subreddit name")

    return subreddit_name.lower(), reddit_account_name


class _GetWarningsForPostRequest(TypedDict):
    account: ReadOnly[NotRequired[str]]
    subreddit: ReadOnly[str]
    file_id: ReadOnly[NotRequired[str]]
    existing_post_id: ReadOnly[NotRequired[str]]
    scheduled_date: ReadOnly[NotRequired[str]]


# @router.authorized_route("/reddit/warnings", method=HttpMethod.GET)
@get("/reddit/warnings", status_code=HTTPStatus.OK)
async def get_warnings_for_post(request: Request):
    principal: Final = get_principal(request)
    params = trycast(_GetWarningsForPostRequest, request.query_params)
    if params is None:
        return Response(
            "Bad request", media_type=MediaType.TEXT, status_code=HTTPStatus.BAD_REQUEST
        )
    warnings = controller.get_reddit_post_warnings_for_single_post(
        principal,
        subreddit=params["subreddit"],
        account=params.get("account"),
        scheduled_date=params.get("scheduled_date"),
        file_id=params.get("file_id"),
        existing_user_visible_post_id=params.get("existing_post_id"),
    )

    return {"warnings": warnings}


class _GetWarningsForBulkPost(Struct, frozen=True):
    posts: list[BulkPost]
    account: str | None = None
    file_id: str | None = None


# As an optimization, this should only get called from the frontend if account or file_id changes
# Otherwise, use the primary endpoint to update warnings for an individual post
# @router.authorized_route("/reddit/warnings/bulk", method=HttpMethod.POST)
@post("/reddit/warnings/bulk")
async def get_warnings_for_bulk_post(request: Request, data: _GetWarningsForBulkPost):
    principal: Final = get_principal(request)
    warnings = controller.get_reddit_post_warnings_for_bulk_posts(
        principal,
        account=data.account,
        file_id=data.file_id,
        posts=data.posts,
    )

    return success({"warnings": warnings})


ROUTES = (
    get_subreddit_rules,
    get_link_flair,
    get_warnings_for_post,
    get_warnings_for_bulk_post,
)
