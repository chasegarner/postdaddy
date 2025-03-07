from http import HTTPStatus
import logging
from typing import Final

from litestar import Request, put

from api.router import get_principal, reddit_indexing_controller
from shared.common_routing import is_admin
from shared.reddit import ContentPeriod
from shared.routing import ErrorResponse

logger: Final = logging.getLogger(__name__)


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
    backfill_subreddit_insights,
    backfill_subreddit_rules,
    backfill_subreddit_autocomplete,
)
