from http import HTTPStatus
from typing import TypedDict

from api.router import get_controller, router
from shared.error import ResourceNotFoundError
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


@router.authorized_route("/reddit/subreddits/list/drafts", method=HttpMethod.GET)
def get_draft_subreddit_filters(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.DRAFT, limit=15
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/scheduled", method=HttpMethod.GET)
def get_scheduled_subreddit_filters(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.SCHEDULED, limit=15
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/attention", method=HttpMethod.GET)
def get_attention_subreddit_filters(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.ATTENTION, limit=15
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/completed", method=HttpMethod.GET)
def get_completed_subreddit_filters(_context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.COMPLETED, limit=15
    )

    return success({"filters": results})


class BasicSubredditRequest(TypedDict):
    name: str


@router.authorized_route("/reddit/subreddits/info", method=HttpMethod.GET)
def get_subreddit_info_for_user(context: RequestContext, principal: Principal):

    request = trycast(BasicSubredditRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request body")

    controller = get_controller(principal)

    data = controller.get_subreddit_data_for_user(principal, request["name"])

    return success({"data": data})


@router.authorized_route("/reddit/subreddits/favorite", method=HttpMethod.PUT)
def set_subreddit_as_favorite(context: RequestContext, principal: Principal):

    request = trycast(BasicSubredditRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request body")

    controller = get_controller(principal)

    try:
        normalized_subreddit_name = controller.favorite_subreddit(
            principal, request["name"]
        )
    except ResourceNotFoundError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Subreddit is invalid")

    return success({"favorited": normalized_subreddit_name})


@router.authorized_route("/reddit/subreddits/unfavorite", method=HttpMethod.PUT)
def set_subreddit_as_unfavorited(context: RequestContext, principal: Principal):

    request = trycast(BasicSubredditRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request body")

    controller = get_controller(principal)

    try:
        normalized_subreddit_name = controller.unfavorite_subreddit(
            principal, request["name"]
        )
    except ResourceNotFoundError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Subreddit is invalid")

    return success({"unfavorited": normalized_subreddit_name})


class _GetSubredditAutocompletionsRequestBase(TypedDict, total=False):
    status: str


class _GetSubredditAutocompletionsRequest(_GetSubredditAutocompletionsRequestBase):
    query: str


@router.authorized_route("/reddit/subreddits/autocomplete", method=HttpMethod.GET)
def get_subreddit_autocompletions(context: RequestContext, principal: Principal):
    request = trycast(_GetSubredditAutocompletionsRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad query or status")

    if raw_status := request.get("status"):
        try:
            status = LifecycleStatus(raw_status)
        except ValueError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid status")
    else:
        status = None

    controller = get_controller(principal)

    if request["query"].strip() == "":
        subreddits = controller.get_recent_subreddit_filter_autocompletions(
            principal, status=status, limit=5
        )
    else:
        subreddits = controller.get_subreddit_filter_autocompletions(
            principal, request["query"], status=status, limit=5
        )

    return success({"subreddit": subreddits})
