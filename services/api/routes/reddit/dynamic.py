# Rules and flair, real-time loaded stuff...
from http import HTTPStatus
from typing import Any, NotRequired, ReadOnly, TypedDict

from api.router import controller, router
from api.warnings_pipeline import BulkPost
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    TypedErrorResponse,
    success,
)
from shared.tc import trycast
from shared.util import is_none_or_empty_string


@router.authorized_route("/reddit/subreddit/rules", method=HttpMethod.GET)
def get_subreddit_rules(context: RequestContext, principal: Principal):
    subreddit_name, reddit_account_name = _get_params(context)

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


@router.authorized_route("/reddit/subreddit/link-flair", method=HttpMethod.GET)
def get_link_flair(context: RequestContext, principal: Principal):
    subreddit_name, account_name = _get_params(context)

    flair = controller.get_subreddit_link_flair(principal, subreddit_name, account_name)

    if flair is None:
        raise TypedErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "unavailable")

    return success({"flair": flair})


def _get_params(context: RequestContext):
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


@router.authorized_route("/reddit/warnings", method=HttpMethod.GET)
def get_warnings_for_post(context: RequestContext, principal: Principal):
    request = trycast(_GetWarningsForPostRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")
    warnings = controller.get_reddit_post_warnings_for_single_post(
        principal,
        subreddit=request["subreddit"],
        account=request.get("account"),
        scheduled_date=request.get("scheduled_date"),
        file_id=request.get("file_id"),
        existing_user_visible_post_id=request.get("existing_post_id"),
    )

    return success({"warnings": warnings})


class _GetWarningsForBulkPost(TypedDict):
    account: ReadOnly[NotRequired[str]]
    file_id: ReadOnly[NotRequired[str]]
    posts: ReadOnly[list[BulkPost]]


# As an optimization, this should only get called from the frontend if account or file_id changes
# Otherwise, use the primary endpoint to update warnings for an individual post
@router.authorized_route("/reddit/warnings/bulk", method=HttpMethod.POST)
def get_warnings_for_bulk_post(context: RequestContext, principal: Principal):
    request = trycast(_GetWarningsForBulkPost, context.body)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad request")
    warnings = controller.get_reddit_post_warnings_for_bulk_posts(
        principal,
        account=request.get("account"),
        file_id=request.get("file_id"),
        posts=request["posts"],
    )

    return success({"warnings": warnings})
