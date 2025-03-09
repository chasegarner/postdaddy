from http import HTTPStatus
import logging
from typing import Final, Literal, TypedDict

from litestar import Request, Response, get
from msgspec import Struct

from api.model import Success, SuccessResponse
from api.router import (
    get_principal,
    reddit_indexing_controller,
    user_operations_controller,
)

# TODO (WGSI): Should not import from "indexing" here
from indexing.handlers.autocomplete import SubredditAutocompleteResponse
from indexing.handlers.redditor import RedditorDataResponse
from indexing.handlers.subreddits.handler import (
    AllBestDateTimeForSubredditResponse,
    AllSubredditDataResponse,
    PaginatedPostsResponse,
    SubredditAttributesResponse,
)
from shared.common_routing import resolve_timezone
from shared.reddit import ContentPeriod
from shared.routing import ErrorResponse

logger: Final = logging.getLogger(__name__)


class SubredditDataRequest(Struct, frozen=True):
    period: ContentPeriod | str


@get("/reddit/data/subreddit/{subreddit_name:str}/all")
async def get_subreddit_data(
    request: Request, subreddit_name: str, query: SubredditDataRequest
) -> SuccessResponse[AllSubredditDataResponse]:
    _principal: Final = get_principal(request)
    return SuccessResponse(
        data=reddit_indexing_controller.get_subreddit_data(
            subreddit_name, ContentPeriod(query.period)
        )
    )


@get("/reddit/data/subreddit/{subreddit_name:str}/attributes")
async def get_subreddit_attributes(
    request: Request, subreddit_name: str
) -> SuccessResponse[SubredditAttributesResponse]:
    _principal: Final = get_principal(request)
    return SuccessResponse(
        data=reddit_indexing_controller.get_subreddit_attributes(subreddit_name)
    )


class InspirationPage(Struct, frozen=True):
    size: str | None = None
    page: str | None = None
    period: ContentPeriod | str | None = None
    type: Literal["media", "all"] | None = None


@get("/reddit/data/subreddit/{subreddit_name:str}/inspiration")
async def get_subreddit_inspiration_data(
    request: Request, subreddit_name: str, query: InspirationPage
) -> Success[PaginatedPostsResponse]:
    _principal: Final = get_principal(request)

    try:
        size = int(query.size or 25)
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad size")

    try:
        page = int(query.page or 0)
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad page")

    media_only = (query.type or "all") == "media"

    try:
        results = reddit_indexing_controller.get_paginated_post_data(
            subreddit_name=subreddit_name,
            period=ContentPeriod(query.period or ContentPeriod.YEAR),
            page_size=size,
            page_number=page,
            media_only=media_only,
        )
    except ValueError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post range")

    if results["status"] == "pending":
        return Response(SuccessResponse(data=results), status_code=HTTPStatus.ACCEPTED)

    return SuccessResponse(data=results)


@get("/reddit/data/redditor/{username:str}/all")
async def get_user_data(
    request: Request, username: str
) -> SuccessResponse[RedditorDataResponse]:
    _principal: Final = get_principal(request)
    return SuccessResponse(data=reddit_indexing_controller.get_redditor_data(username))


class GetBestTimesRequest(Struct, frozen=True):
    localzone: str


@get("/reddit/data/subreddit/{subreddit_name:str}/times")
async def get_subreddit_times(
    request: Request, subreddit_name: str, query: GetBestTimesRequest
) -> SuccessResponse[AllBestDateTimeForSubredditResponse]:
    principal: Final = get_principal(request)
    settings = user_operations_controller.get_settings(principal.user)
    timezone = resolve_timezone(query.localzone, settings)
    return SuccessResponse(
        data=reddit_indexing_controller.get_best_times_for_subreddit(
            subreddit_name, ContentPeriod("year"), timezone
        )
    )


class SubredditAutocompleteRequest(Struct, frozen=True):
    name: str
    nsfw: str | None = None


@get("/public/reddit/data/subreddit/autocomplete", status_code=HTTPStatus.OK)
async def get_subreddit_autocompletions(
    query: SubredditAutocompleteRequest,
) -> Success[SubredditAutocompleteResponse]:
    data = reddit_indexing_controller.get_subreddit_name_autocompletions(
        query.name, nsfw=query.nsfw == "true"
    )
    if data["status"] == "pending":
        return Response(SuccessResponse(data=data), status_code=HTTPStatus.ACCEPTED)
    elif data["status"] == "unavailable":
        return Response(
            SuccessResponse(data=data), status_code=HTTPStatus.SERVICE_UNAVAILABLE
        )
    return SuccessResponse(data=data)


ROUTES = (
    get_subreddit_data,
    get_subreddit_attributes,
    get_subreddit_inspiration_data,
    get_user_data,
    get_subreddit_times,
    get_subreddit_autocompletions,
)
