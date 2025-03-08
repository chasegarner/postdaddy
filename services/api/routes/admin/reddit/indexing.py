from http import HTTPStatus
import logging
from typing import Final, TypedDict

from litestar import Request, put

from api.router import reddit_indexing_controller
from shared.reddit import ContentPeriod

logger: Final = logging.getLogger(__name__)


class BackfillResultReponse(TypedDict):
    status: str


@put(
    "/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/insights",
    status_code=HTTPStatus.OK,
)
async def backfill_subreddit_insights(
    request: Request, subreddit_name: str
) -> BackfillResultReponse:
    result = reddit_indexing_controller.force_request_index_subreddit_posts(
        subreddit_name, ContentPeriod(request.query_params.get("period") or "year")
    )
    return {"status": result}


@put(
    "/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/rules",
    status_code=HTTPStatus.OK,
)
async def backfill_subreddit_rules(subreddit_name: str) -> BackfillResultReponse:
    result = reddit_indexing_controller.force_request_subreddit_metadata(subreddit_name)
    if not result or result["metadata"] is None:
        status = "pending"
    elif result["metadata"]["code"] is not None:
        status = "failed"
    else:
        status = "ready"

    return {"status": status}


class _InnerAutocompleteBackfillResultResponse(TypedDict):
    nsfw: str
    sfw: str


class AutocompleteBackfillResultResponse(TypedDict):
    status: _InnerAutocompleteBackfillResultResponse


@put(
    "/admin/reddit/data/subreddit/{subreddit_name:str}/backfill/autocomplete",
    status_code=HTTPStatus.OK,
)
async def backfill_subreddit_autocomplete(
    subreddit_name: str,
) -> AutocompleteBackfillResultResponse:
    (
        nsfw_data,
        sfw_data,
    ) = reddit_indexing_controller.force_request_subreddit_autocomplete(subreddit_name)

    return {"status": {"nsfw": nsfw_data["status"], "sfw": sfw_data["status"]}}


ROUTES = (
    backfill_subreddit_insights,
    backfill_subreddit_rules,
    backfill_subreddit_autocomplete,
)
