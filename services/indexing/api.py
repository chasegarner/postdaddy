import functools
from http import HTTPStatus
import logging
from typing import Literal, NotRequired, TypedDict

from aws_lambda_powertools import Tracer

from indexing.handlers.autocomplete import SubredditAutocompleteHandler
from indexing.handlers.redditor import RedditorHandler
from indexing.handlers.subreddits.handler import (
    SubredditMetadataHandler,
    SubredditPostsHandler,
)
from shared.cognito import HighLevelCognitoClient
from shared.common_routing import make_user_principal_builder, resolve_timezone
from shared.config import (
    ConfigGetter,
    get_subreddit_autocomplete_indexing_period,
    get_subreddit_metadata_indexing_period,
    get_subreddit_posts_indexing_period,
)
from shared.dynamo import DynamoAdapter
from shared.environment import get_application_stage_name, require
from shared.principal import Principal
from shared.reddit import ContentPeriod
from shared.reddit.authorization import (
    RedditConnectionsAccessor,
    TokenGetter,
    has_service_tokens_for,
)
from shared.reddit.client import RedditClient, RedditSecret
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    PrincipalRouter,
    RequestContext,
    respond,
    success,
)
from shared.secret import get_typed_secret
from shared.settings import SettingsAccessor
from shared.sqs import SqsAdapter
from shared.tc import trycast
from shared.types import LambdaApiGatewayEvent, LambdaContext
from shared.user import NativeUserManager, ReadOnlyUserManager

_STAGE = get_application_stage_name()
_IS_DEV = _STAGE != "prod"
_USER_POOL_ID = require("USER_POOL_ID")
_INDEX_TABLE_NAME = require("INDEX_TABLE_NAME")
_EVENT_QUEUE_URL = require("EVENT_QUEUE_URL")
_SETTINGS_TABLE_NAME = require("SETTINGS_TABLE_NAME")
_SOCIAL_ACCOUNTS_TABLE_NAME = require("SOCIAL_ACCOUNTS_TABLE_NAME")
_REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")
_USERS_TABLE_NAME = require("USERS_TABLE_NAME")
_APP_CONFIG_BUCKET = require("APP_CONFIG_BUCKET")

logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)

tracer = Tracer(service="IndexingService")
_user_manager = ReadOnlyUserManager(
    NativeUserManager(DynamoAdapter(_USERS_TABLE_NAME)),
    HighLevelCognitoClient(_USER_POOL_ID),
)


router = PrincipalRouter[Principal](
    make_user_principal_builder(_user_manager), development=_IS_DEV
)
_index_table_adapter = DynamoAdapter(_INDEX_TABLE_NAME)
_event_queue_adapter = SqsAdapter(_EVENT_QUEUE_URL)
_redditor_handler = RedditorHandler(
    _index_table_adapter, _event_queue_adapter, allow_new_indexing=True
)
_reddit_secret = get_typed_secret(_REDDIT_SECRET_NAME, RedditSecret)
_reddit_client = RedditClient(_reddit_secret)
_social_accounts_table_adapter = DynamoAdapter(_SOCIAL_ACCOUNTS_TABLE_NAME)
_service_token_getter = TokenGetter(
    RedditConnectionsAccessor(
        reddit_table_adapter=_social_accounts_table_adapter,
        base_api_endpoint="",
        reddit_secret=_reddit_secret,
        reddit_client=_reddit_client,
    )
)
_get_app_config = ConfigGetter(_APP_CONFIG_BUCKET).get_app_config
_subreddit_handler = SubredditPostsHandler(
    _index_table_adapter,
    _event_queue_adapter,
    _reddit_client,
    functools.partial(_service_token_getter.get_latest_token, "indexing"),
    allow_new_indexing=True,
    get_indexing_periods=(
        lambda: get_subreddit_posts_indexing_period(_get_app_config())
    ),
)

_subreddit_autocomplete_handler = SubredditAutocompleteHandler(
    _index_table_adapter,
    _event_queue_adapter,
    has_indexing_account=has_service_tokens_for(
        _social_accounts_table_adapter, "indexing"
    ),
    has_sfw_indexing_account=has_service_tokens_for(
        _social_accounts_table_adapter, "indexing_sfw"
    ),
    allow_new_indexing=True,
    get_indexing_period=(
        lambda: get_subreddit_autocomplete_indexing_period(_get_app_config())
    ),
)
_subreddit_rules_handler = SubredditMetadataHandler(
    _index_table_adapter,
    _event_queue_adapter,
    _reddit_client,
    allow_new_indexing=True,
    get_indexing_period=(
        lambda: get_subreddit_metadata_indexing_period(_get_app_config())
    ),
    get_access_token=functools.partial(
        _service_token_getter.get_latest_token, "indexing"
    ),
)
_settings_accessor = SettingsAccessor(DynamoAdapter(_SETTINGS_TABLE_NAME))


@tracer.capture_lambda_handler  # type: ignore
def handler(event: LambdaApiGatewayEvent, _context: LambdaContext):
    tracer.put_annotation(
        "operation", f'{event["requestContext"]["http"]["method"]} {event["rawPath"]}'
    )
    try:
        return router.run(event)
    except Exception:
        logger.exception("Completely unhandled exception")
        raise


class SubredditDataRequest(TypedDict):
    name: str
    period: ContentPeriod | str


@router.authorized_route("/reddit/data/subreddit/all", method=HttpMethod.GET)
def get_subreddit_data(context: RequestContext, _principal: Principal):
    request = trycast(SubredditDataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return _subreddit_handler.get_all_data(
        request["name"].lower(), ContentPeriod(request["period"])
    )


class SubredditMetadataRequest(TypedDict):
    name: str


@router.authorized_route("/reddit/data/subreddit/attributes", method=HttpMethod.GET)
def get_subreddit_attributes(context: RequestContext, _principal: Principal):
    request = trycast(SubredditMetadataRequest, context.query_params)
    if request is None:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Must specify subreddit name")
    return _subreddit_rules_handler.get_attributes_with_status(request["name"])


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
        results = _subreddit_handler.get_paginated_posts(
            subreddit_name=request["name"].lower(),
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
    return _redditor_handler.get_all_data(request["user"])


class GetBestTimesRequest(TypedDict):
    name: str
    localzone: str


@router.authorized_route("/reddit/data/subreddit/times", method=HttpMethod.GET)
def get_subreddit_times(context: RequestContext, principal: Principal):
    request = trycast(GetBestTimesRequest, context.query_params)
    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid request")
    settings = _settings_accessor.get_settings(principal.user.id)
    timezone = resolve_timezone(request["localzone"], settings)
    return _subreddit_handler.get_all_best_time_data(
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
    data = _subreddit_autocomplete_handler.get_all_data(
        request["name"].lower(), nsfw=request.get("nsfw", "true") == "true"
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
    result = _subreddit_handler.force_request_indexing(
        request["name"].lower(), ContentPeriod(request["period"])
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
    result = _subreddit_rules_handler.get_raw_metadata(request["name"].lower())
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

    nsfw_data = _subreddit_autocomplete_handler.get_all_data(
        request["name"].lower(), nsfw=True
    )
    sfw_data = _subreddit_autocomplete_handler.get_all_data(
        request["name"].lower(), nsfw=False
    )

    return {"status": {"nsfw": nsfw_data["status"], "sfw": sfw_data["status"]}}
