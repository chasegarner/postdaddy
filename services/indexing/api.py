from http import HTTPStatus
import logging
from typing import TypedDict, Union

from trycast import trycast  # type: ignore

from indexing.best import get_ten_best_time_offsets
from indexing.handlers.autocomplete import SubredditAutocompleteHandler
from indexing.handlers.redditor import RedditorHandler
from indexing.handlers.subreddit import Period, SubredditHandler
from shared.dynamo import DynamoAdapter
from shared.reddit.authorization import ScriptAppRedditSecret
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    respond,
    RequestContext,
    success,
)
from shared.secret import get_optional_typed_secret
from shared.sqs import SqsAdapter
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import User, UserPool
from shared.util import require


_STAGE = require("STAGE")
_IS_DEV = _STAGE != "prod"
_USER_POOL_ID = require("USER_POOL_ID")
_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_INDEX_BOT_SECRET_NAME = require("INDEX_BOT_SECRET_NAME")

logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

_user_pool = UserPool(_USER_POOL_ID)


def _build_user(context: RequestContext):
    if not (auth_token := context.cookies.get("auth")):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Cookies missing")
    user = _user_pool.get_user(auth_token)
    if not user:
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "User not found")
    return user


router = PrincipalRouter[User](_build_user, development=_IS_DEV)
_index_bot_secret = get_optional_typed_secret(
    _INDEX_BOT_SECRET_NAME, ScriptAppRedditSecret
)
_index_table_adapter = DynamoAdapter(_INDEX_TABLE_NAME)
_event_queue_adapter = SqsAdapter(_EVENT_QUEUE_URL)
_redditor_handler = RedditorHandler(_index_table_adapter, _event_queue_adapter)
_subreddit_handler = SubredditHandler(_index_table_adapter, _event_queue_adapter)
_subreddit_autocomplete_handler = SubredditAutocompleteHandler(
    _index_table_adapter, _event_queue_adapter, _index_bot_secret
)


def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


@router.route("/reddit/data/test", method=HttpMethod.GET)
def check_public(context: RequestContext):
    return success({"passed": True})


class SubredditDataRequest(TypedDict):
    name: str
    period: Union[Period, str]


@router.authorized_route("/reddit/data/subreddit/all", method=HttpMethod.GET)
def get_subreddit_data(context: RequestContext, user: User):
    request = trycast(SubredditDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return _subreddit_handler.get_all_data(
        request["name"].lower(), Period(request["period"])
    )


class _InspirationPageBase(TypedDict, total=False):
    size: str
    page: str
    period: Union[Period, str]


class InspirationPage(_InspirationPageBase):
    name: str


@router.authorized_route("/reddit/data/subreddit/inspiration", method=HttpMethod.GET)
def get_subreddit_inspiration_data(context: RequestContext, user: User):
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

    results = _subreddit_handler.get_paginated_media_posts(
        request["name"].lower(),
        Period(request.get("period", Period.YEAR)),
        page_size=size,
        page_number=page,
    )

    if results["status"] == "pending":
        return respond(HTTPStatus.ACCEPTED, results)

    return success(results)


class RedditorDataRequest(TypedDict):
    user: str


@router.authorized_route("/reddit/data/redditor/all", method=HttpMethod.GET)
def get_user_data(context: RequestContext, user: User):
    request = trycast(RedditorDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify username")
    return _redditor_handler.get_all_data(request["user"])


class _GetSubredditTimesBaseRequestOptional(TypedDict, total=False):
    localzone: str


class _GetSubredditTimesBaseRequest(_GetSubredditTimesBaseRequestOptional):
    subreddit: str


class GetWeeklyTopSubredditTimes(_GetSubredditTimesBaseRequest):
    pass


class GetSubredditTimesRelativeRequest(_GetSubredditTimesBaseRequest):
    relative: str


class GetSubredditTimesAbsoluteRequest(_GetSubredditTimesBaseRequest):
    date: str


GetSubredditTimesRequest = Union[
    GetSubredditTimesRelativeRequest, GetSubredditTimesAbsoluteRequest
]


@router.route("/public/reddit/data/subreddit/times", method=HttpMethod.GET)
def get_fixed_subreddit_times(context: RequestContext):
    request = trycast(SubredditDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    if request.get("localzone") is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must include local timezone")
    return _subreddit_handler.get_time_data(
        request["name"].lower(), Period(request["period"])
    )


# @router.authorized_route("/reddit/data/subreddit/times", method=HttpMethod.GET)
# def get_subreddit_times(context: RequestContext, user: User):
#     request = trycast(GetSubredditTimesRequest, context.query_params)
#     if request is None:
#         raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
#     # resolve_timezone()
#     return success()


@router.route("/public/reddit/data/subreddit/times/top", method=HttpMethod.GET)
def get_subreddit_times(context: RequestContext):
    request = trycast(SubredditDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    # resolve_timezone()
    raw_time_data = _subreddit_handler.get_raw_time_data(
        request["name"], Period(request["period"])
    )

    if not raw_time_data:
        return {"status": "pending"}

    return {
        "status": "ready",
        "top": get_ten_best_time_offsets(
            raw_time_data["heatmap_data"],
            raw_time_data["best_time_per_hour_data"],
        ),
    }


class _SubredditAutocompleteRequestBase(TypedDict, total=False):
    nsfw: str


class SubredditAutocompleteRequest(_SubredditAutocompleteRequestBase):
    name: str


@router.route("/public/reddit/data/subreddit/autocomplete", method=HttpMethod.GET)
def get_subreddit_autocompletions(context: RequestContext):
    request = trycast(SubredditAutocompleteRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    data = _subreddit_autocomplete_handler.get_all_data(
        request["name"].lower(), request.get("nsfw", "true") == "true"
    )
    if data["status"] == "pending":
        return respond(HTTPStatus.ACCEPTED, data)
    elif data["status"] == "unavailable":
        return respond(HTTPStatus.SERVICE_UNAVAILABLE, data)
    return success(data)
