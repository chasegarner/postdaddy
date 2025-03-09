from http import HTTPStatus
from typing import Final, NotRequired, ReadOnly, TypedDict

from litestar import Request, get, put
from msgspec import Struct

from api.model import SuccessResponse
from api.router import controller, get_principal
from shared.error import ResourceNotFoundError
from shared.post_model import LifecycleStatus
from shared.reddit.subreddits import UserVisibleSubredditData
from shared.routing import ErrorResponse
from shared.tc import trycast


class FiltersResponse(TypedDict):
    filters: list[str]


@get("/reddit/subreddits/list/drafts")
async def get_draft_subreddit_filters(
    request: Request,
) -> SuccessResponse[FiltersResponse]:
    principal: Final = get_principal(request)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.DRAFT, limit=15
    )

    return SuccessResponse(data={"filters": results})


@get("/reddit/subreddits/list/scheduled")
async def get_scheduled_subreddit_filters(
    request: Request,
) -> SuccessResponse[FiltersResponse]:
    principal: Final = get_principal(request)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.SCHEDULED, limit=15
    )

    return SuccessResponse(data={"filters": results})


@get("/reddit/subreddits/list/attention")
async def get_attention_subreddit_filters(
    request: Request,
) -> SuccessResponse[FiltersResponse]:
    principal: Final = get_principal(request)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.ATTENTION, limit=15
    )

    return SuccessResponse(data={"filters": results})


@get("/reddit/subreddits/list/completed")
async def get_completed_subreddit_filters(
    request: Request,
) -> SuccessResponse[FiltersResponse]:
    principal: Final = get_principal(request)
    results = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.COMPLETED, limit=15
    )

    return SuccessResponse(data={"filters": results})


class BasicSubredditRequest(Struct, frozen=True):
    name: str


class SubredditUserInfoResponse(TypedDict):
    data: UserVisibleSubredditData


@get("/reddit/subreddit/{subreddit_name:str}/info")
async def get_subreddit_info_for_user(
    request: Request, subreddit_name: str
) -> SuccessResponse[SubredditUserInfoResponse]:
    principal: Final = get_principal(request)
    data = controller.get_subreddit_data_for_user(principal, subreddit_name)

    return SuccessResponse(data={"data": data})


class FavoriteSubredditResponse(TypedDict):
    favorited: str


# @router.authorized_route("/reddit/subreddits/favorite", method=HttpMethod.PUT)
@put("/reddit/subreddits/favorite")
async def set_subreddit_as_favorite(
    request: Request, data: BasicSubredditRequest
) -> SuccessResponse[FavoriteSubredditResponse]:
    principal: Final = get_principal(request)

    try:
        normalized_subreddit_name = controller.favorite_subreddit(principal, data.name)
    except ResourceNotFoundError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Subreddit is invalid")

    return SuccessResponse(data={"favorited": normalized_subreddit_name})


class UnfavoriteSubredditResponse(TypedDict):
    unfavorited: str


@put("/reddit/subreddits/unfavorite")
async def set_subreddit_as_unfavorited(
    request: Request, data: BasicSubredditRequest
) -> SuccessResponse[UnfavoriteSubredditResponse]:
    principal: Final = get_principal(request)

    try:
        normalized_subreddit_name = controller.unfavorite_subreddit(
            principal, data.name
        )
    except ResourceNotFoundError:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Subreddit is invalid")

    return SuccessResponse(data={"unfavorited": normalized_subreddit_name})


class _GetSubredditAutocompletionsRequest(TypedDict):
    query: ReadOnly[str]
    status: ReadOnly[NotRequired[str]]


class SubredditAutocompletionsResponse(TypedDict):
    subreddit: list[str]


@get("/reddit/subreddits/autocomplete")
async def get_subreddit_autocompletions(
    request: Request,
) -> SuccessResponse[SubredditAutocompletionsResponse]:
    principal: Final = get_principal(request)
    params = trycast(_GetSubredditAutocompletionsRequest, request.query_params)

    if not params:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Bad query or status")

    if raw_status := params.get("status"):
        try:
            status = LifecycleStatus(raw_status)
        except ValueError:
            raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid status")
    else:
        status = None

    if params["query"].strip() == "":
        subreddits = controller.get_recent_subreddit_filter_autocompletions(
            principal, status=status, limit=5
        )
    else:
        subreddits = controller.get_subreddit_filter_autocompletions(
            principal, params["query"], status=status, limit=5
        )

    return SuccessResponse(data={"subreddit": subreddits})


ROUTES = (
    get_draft_subreddit_filters,
    get_scheduled_subreddit_filters,
    get_attention_subreddit_filters,
    get_completed_subreddit_filters,
    get_subreddit_info_for_user,
    set_subreddit_as_favorite,
    set_subreddit_as_unfavorited,
    get_subreddit_autocompletions,
)
