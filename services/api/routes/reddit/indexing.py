from http import HTTPStatus
import logging
from typing import Literal, NotRequired, TypedDict

from api.router import reddit_indexing_controller, router, user_operations_controller
from shared.common_routing import resolve_timezone
from shared.principal import Principal
from shared.reddit import ContentPeriod
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond, success
from shared.tc import trycast

logger = logging.getLogger(__name__)


class SubredditDataRequest(TypedDict):
    name: str
    period: ContentPeriod | str


@router.authorized_route("/reddit/data/subreddit/all", method=HttpMethod.GET)
def get_subreddit_data(context: RequestContext, _principal: Principal):
    request = trycast(SubredditDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return reddit_indexing_controller.get_subreddit_data(
        request["name"], ContentPeriod(request["period"])
    )


class SubredditMetadataRequest(TypedDict):
    name: str


@router.authorized_route("/reddit/data/subreddit/attributes", method=HttpMethod.GET)
def get_subreddit_attributes(context: RequestContext, _principal: Principal):
    request = trycast(SubredditMetadataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return reddit_indexing_controller.get_subreddit_attributes(request["name"])


class InspirationPage(TypedDict):
    name: str
    size: NotRequired[str]
    page: NotRequired[str]
    period: NotRequired[ContentPeriod | str]
    type: NotRequired[Literal["media", "all"]]


@router.authorized_route("/reddit/data/subreddit/inspiration", method=HttpMethod.GET)
def get_subreddit_inspiration_data(context: RequestContext, _principal: Principal):
    request = trycast(InspirationPage, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad page request")

    try:
        size = int(request["size"])
    except KeyError:
        size = 25
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad size")

    try:
        page = int(request["page"])
    except KeyError:
        page = 0
    except (ValueError, TypeError):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad page")

    media_only = request.get("type", "all") == "media"

    try:
        results = reddit_indexing_controller.get_paginated_post_data(
            subreddit_name=request["name"],
            period=ContentPeriod(request.get("period", ContentPeriod.YEAR)),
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
    user: str


@router.authorized_route("/reddit/data/redditor/all", method=HttpMethod.GET)
def get_user_data(context: RequestContext, _principal: Principal):
    request = trycast(RedditorDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify username")
    return reddit_indexing_controller.get_redditor_data(request["user"])


class GetBestTimesRequest(TypedDict):
    name: str
    localzone: str


@router.authorized_route("/reddit/data/subreddit/times", method=HttpMethod.GET)
def get_subreddit_times(context: RequestContext, principal: Principal):
    request = trycast(GetBestTimesRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    settings = user_operations_controller.get_settings(principal.user)
    timezone = resolve_timezone(request["localzone"], settings)
    return reddit_indexing_controller.get_best_times_for_subreddit(
        request["name"], ContentPeriod("year"), timezone
    )


class SubredditAutocompleteRequest(TypedDict):
    name: str
    nsfw: NotRequired[str]


@router.route("/public/reddit/data/subreddit/autocomplete", method=HttpMethod.GET)
def get_subreddit_autocompletions(context: RequestContext):
    request = trycast(SubredditAutocompleteRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    data = reddit_indexing_controller.get_subreddit_name_autocompletions(
        request["name"], nsfw=request.get("nsfw", "true") == "true"
    )
    if data["status"] == "pending":
        return respond(HTTPStatus.ACCEPTED, data)
    elif data["status"] == "unavailable":
        return respond(HTTPStatus.SERVICE_UNAVAILABLE, data)
    return success(data)


@router.route("/admin/reddit/data/subreddit/backfill/insights", method=HttpMethod.PUT)
def backfill_subreddit_insights(context: RequestContext):
    # TODO (Launch): Add a header with an encrypted password to protect the endpoint
    request = trycast(SubredditDataRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Incorrect format")
    result = reddit_indexing_controller.force_request_index_subreddit_posts(
        request["name"], ContentPeriod(request["period"])
    )
    return {"status": result}


class _SubredditBackfillRequest(TypedDict):
    name: str


@router.route("/admin/reddit/data/subreddit/backfill/rules", method=HttpMethod.PUT)
def backfill_subreddit_rules(context: RequestContext):
    # TODO (Launch): Add a header with an encrypted password to protect the endpoint
    request = trycast(_SubredditBackfillRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Incorrect format")
    result = reddit_indexing_controller.force_request_subreddit_metadata(
        request["name"]
    )
    if not result or result["metadata"] is None:
        status = "pending"
    elif result["metadata"]["code"] is not None:
        status = "failed"
    else:
        status = "ready"

    return {"status": status}


@router.route(
    "/admin/reddit/data/subreddit/backfill/autocomplete", method=HttpMethod.PUT
)
def backfill_subreddit_autocomplete(context: RequestContext):
    # TODO (Launch): Add a header with an encrypted password to protect the endpoint
    request = trycast(_SubredditBackfillRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Incorrect format")

    (
        nsfw_data,
        sfw_data,
    ) = reddit_indexing_controller.force_request_subreddit_autocomplete(request["name"])

    return {"status": {"nsfw": nsfw_data["status"], "sfw": sfw_data["status"]}}
