# Rules and flair, real-time loaded stuff...
from http import HTTPStatus
from typing import Any, TypedDict

from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import (
    ErrorResponse,
    HttpMethod,
    RequestContext,
    TypedErrorResponse,
    success,
)
from shared.util import is_none_or_empty_string


@router.authorized_route("/reddit/subreddit/rules", method=HttpMethod.GET)
def get_subreddit_rules(context: RequestContext, principal: Principal):
    subreddit_name, reddit_account_name = _get_params(context)

    controller = get_controller(principal)

    rules = controller.get_subreddit_metadata(
        principal, subreddit_name, reddit_account_name
    )

    if rules["code"]:
        return success({"available": False, "code": rules["code"]})

    response: dict[str, Any] = {"available": True, "rules": rules["rules"]}

    if rules["attributes"]:
        response["display_name"] = rules["attributes"]["display_name"]

    return success(response)


class GetLinkFlairRequest(TypedDict):
    account: str
    subreddit: str


@router.authorized_route("/reddit/subreddit/link-flair", method=HttpMethod.GET)
def get_link_flair(context: RequestContext, principal: Principal):
    subreddit_name, account_name = _get_params(context)

    controller = get_controller(principal)

    flair = controller.get_subreddit_link_flair(principal, subreddit_name, account_name)

    if flair is None:
        raise TypedErrorResponse(HTTPStatus.INTERNAL_SERVER_ERROR, "unavailable")

    return success({"flair": flair})


def _get_params(context: RequestContext):
    if is_none_or_empty_string(reddit_account_name := context.query_params["account"]):
        reddit_account_name = None
    if is_none_or_empty_string(subreddit_name := context.query_params["subreddit"]):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing subreddit name")

    return subreddit_name.lower(), reddit_account_name
