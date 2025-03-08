# Rules and flair, real-time loaded stuff...
from http import HTTPStatus
from typing import Final, Literal, NotRequired, TypedDict

from litestar import Request, get, post
from msgspec import Struct

from api.model import SuccessResponse
from api.router import controller, get_principal
from api.warnings_pipeline import BulkPost, PostWarning
from shared.reddit.flair import UserVisibleLinkFlair
from shared.reddit.validator_model import SubredditErrorCode, SubredditSpecificRules
from shared.routing import TypedErrorResponse


class CommonParams(Struct, frozen=True):
    account: str | None = None


class SubredditRulesAvailableResponse(TypedDict):
    available: Literal[True]
    rules: SubredditSpecificRules | None
    display_name: NotRequired[str]


class SubredditRulesUnavailableResponse(TypedDict):
    available: Literal[False]
    code: SubredditErrorCode


@get("/reddit/subreddit/{subreddit_name:str}/rules")
async def get_subreddit_rules(
    request: Request, subreddit_name: str, query: CommonParams
) -> SuccessResponse[
    SubredditRulesAvailableResponse | SubredditRulesUnavailableResponse
]:
    principal: Final = get_principal(request)

    rules = controller.get_subreddit_metadata(principal, subreddit_name, query.account)

    if rules["code"]:
        return SuccessResponse(data={"available": False, "code": rules["code"]})

    response: SubredditRulesAvailableResponse = {
        "available": True,
        "rules": rules["rules"],
    }

    if rules["attributes"]:
        response["display_name"] = rules["attributes"]["display_name"]

    return SuccessResponse(data=response)


class LinkFlairResponse(TypedDict):
    flair: list[UserVisibleLinkFlair]


@get("/reddit/subreddit/{subreddit_name:str}/link-flair")
async def get_link_flair(
    request: Request, subreddit_name: str, query: CommonParams
) -> SuccessResponse[LinkFlairResponse]:
    principal: Final = get_principal(request)

    flair = controller.get_subreddit_link_flair(
        principal, subreddit_name, query.account
    )

    if flair is None:
        raise TypedErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "unavailable")

    return SuccessResponse(data={"flair": flair})


class _GetWarningsForPostRequest(Struct, frozen=True):
    subreddit: str
    account: str | None = None
    file_id: str | None = None
    existing_post_id: str | None = None
    scheduled_date: str | None = None


class WarningsForSinglePostResponse(TypedDict):
    warnings: list[PostWarning]


@get("/reddit/warnings", status_code=HTTPStatus.OK)
async def get_warnings_for_post(
    request: Request, query: _GetWarningsForPostRequest
) -> SuccessResponse[WarningsForSinglePostResponse]:
    principal: Final = get_principal(request)

    warnings = controller.get_reddit_post_warnings_for_single_post(
        principal,
        subreddit=query.subreddit,
        account=query.account,
        scheduled_date=query.scheduled_date,
        file_id=query.file_id,
        existing_user_visible_post_id=query.existing_post_id,
    )

    return SuccessResponse(data={"warnings": warnings})


class _GetWarningsForBulkPost(Struct, frozen=True):
    posts: list[BulkPost]
    account: str | None = None
    file_id: str | None = None


class WarningsForBulkPostResponse(TypedDict):
    warnings: dict[str, list[PostWarning]]


# As an optimization, this should only get called from the frontend if account or file_id changes
# Otherwise, use the primary endpoint to update warnings for an individual post
# @router.authorized_route("/reddit/warnings/bulk", method=HttpMethod.POST)
@post("/reddit/warnings/bulk")
async def get_warnings_for_bulk_post(
    request: Request, data: _GetWarningsForBulkPost
) -> SuccessResponse[WarningsForBulkPostResponse]:
    principal: Final = get_principal(request)
    warnings = controller.get_reddit_post_warnings_for_bulk_posts(
        principal,
        account=data.account,
        file_id=data.file_id,
        posts=data.posts,
    )

    return SuccessResponse(data={"warnings": warnings})


ROUTES = (
    get_subreddit_rules,
    get_link_flair,
    get_warnings_for_post,
    get_warnings_for_bulk_post,
)
