from http import HTTPStatus
import logging
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict

from litestar import Request, get, put

from api.router import (
    get_principal,
    reddit_indexing_controller,
    user_operations_controller,
)
from shared.common_routing import is_admin, resolve_timezone
from shared.reddit import ContentPeriod
from shared.routing import ErrorResponse, respond, success
from shared.tc import trycast

logger: Final = logging.getLogger(__name__)


class SubredditDataRequest(TypedDict):
    period: ReadOnly[ContentPeriod | str]


# @router.authorized_route("/reddit/data/subreddit/all", method=HttpMethod.GET)
@get("/reddit/data/subreddit/{subreddit_name:str}/all")
def get_subreddit_data(request: Request, subreddit_name: str):
    _principal: Final = get_principal(request)
    query = trycast(SubredditDataRequest, request.query_params)
    if query is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return reddit_indexing_controller.get_subreddit_data(
        subreddit_name, ContentPeriod(query["period"])
    )


class SubredditMetadataRequest(TypedDict):
    name: ReadOnly[str]


# @router.authorized_route("/reddit/data/subreddit/attributes", method=HttpMethod.GET)
@get("/reddit/data/subreddit/{subreddit_name:str}/attributes")
def get_subreddit_attributes(request: Request, subreddit_name: str):
    _principal: Final = get_principal(request)
    return reddit_indexing_controller.get_subreddit_attributes(subreddit_name)


class InspirationPage(TypedDict):
    size: ReadOnly[NotRequired[str]]
    page: ReadOnly[NotRequired[str]]
    period: ReadOnly[NotRequired[ContentPeriod | str]]
    type: ReadOnly[NotRequired[Literal["media", "all"]]]


# @router.authorized_route("/reddit/data/subreddit/inspiration", method=HttpMethod.GET)
@get("/reddit/data/subreddit/{subreddit_name:str}/inspiration")
def get_subreddit_inspiration_data(request: Request, subreddit_name: str):
    _principal: Final = get_principal(request)
    query = trycast(InspirationPage, request.query_params)
    if query is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad page request")

    try:
        size = int(query.get("size", 25))
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad size")

    try:
        page = int(query.get("page", 0))
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad page")

    media_only = query.get("type", "all") == "media"

    try:
        results = reddit_indexing_controller.get_paginated_post_data(
            subreddit_name=subreddit_name,
            period=ContentPeriod(query.get("period", ContentPeriod.YEAR)),
            page_size=size,
            page_number=page,
            media_only=media_only,
        )
    except ValueError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid post range")

    if results["status"] == "pending":
        return respond(HTTPStatus.ACCEPTED, results)

    return success(results)


class RedditorDataRequest(TypedDict):
    user: ReadOnly[str]


# @router.authorized_route("/reddit/data/redditor/all", method=HttpMethod.GET)
@get("/reddit/data/redditor/{username:str}/all")
def get_user_data(request: Request, username: str):
    _principal: Final = get_principal(request)
    return reddit_indexing_controller.get_redditor_data(username)


class GetBestTimesRequest(TypedDict):
    localzone: ReadOnly[str]


# @router.authorized_route("/reddit/data/subreddit/times", method=HttpMethod.GET)
@get("/reddit/data/subreddit/{subreddit_name:str}/times")
def get_subreddit_times(request: Request, subreddit_name: str):
    principal: Final = get_principal(request)
    query = trycast(GetBestTimesRequest, request.query_params)
    if not query:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    settings = user_operations_controller.get_settings(principal.user)
    timezone = resolve_timezone(query["localzone"], settings)
    return reddit_indexing_controller.get_best_times_for_subreddit(
        subreddit_name, ContentPeriod("year"), timezone
    )


class SubredditAutocompleteRequest(TypedDict):
    name: ReadOnly[str]
    nsfw: ReadOnly[NotRequired[str]]


# @router.route("/public/reddit/data/subreddit/autocomplete", method=HttpMethod.GET)
@get("/public/reddit/data/subreddit/autocomplete")
def get_subreddit_autocompletions(request: Request):
    query = trycast(SubredditAutocompleteRequest, request.query_params)
    if query is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    data = reddit_indexing_controller.get_subreddit_name_autocompletions(
        query["name"], nsfw=query.get("nsfw", "true") == "true"
    )
    if data["status"] == "pending":
        return respond(HTTPStatus.ACCEPTED, data)
    elif data["status"] == "unavailable":
        return respond(HTTPStatus.SERVICE_UNAVAILABLE, data)
    return success(data)


# @router.route("/admin/reddit/data/subreddit/backfill/insights", method=HttpMethod.PUT)
@put("/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/insights")
def backfill_subreddit_insights(request: Request, subreddit_name: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    result = reddit_indexing_controller.force_request_index_subreddit_posts(
        subreddit_name, ContentPeriod(request.query_params.get("period") or "year")
    )
    return {"status": result}


# @router.route("/admin/reddit/data/subreddit/backfill/rules", method=HttpMethod.PUT)
@put("/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/rules")
def backfill_subreddit_rules(request: Request, subreddit_name: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    result = reddit_indexing_controller.force_request_subreddit_metadata(subreddit_name)
    if not result or result["metadata"] is None:
        status = "pending"
    elif result["metadata"]["code"] is not None:
        status = "failed"
    else:
        status = "ready"

    return {"status": status}


# @router.route(
#     "/admin/reddit/data/subreddit/backfill/autocomplete", method=HttpMethod.PUT
# )
@put("/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/autocomplete")
def backfill_subreddit_autocomplete(request: Request, subreddit_name: str):
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    (
        nsfw_data,
        sfw_data,
    ) = reddit_indexing_controller.force_request_subreddit_autocomplete(subreddit_name)

    return {"status": {"nsfw": nsfw_data["status"], "sfw": sfw_data["status"]}}


ROUTES = (
    get_subreddit_data,
    get_subreddit_attributes,
    get_subreddit_inspiration_data,
    get_user_data,
    get_subreddit_times,
    get_subreddit_autocompletions,
    backfill_subreddit_insights,
    backfill_subreddit_rules,
    backfill_subreddit_autocomplete,
)
