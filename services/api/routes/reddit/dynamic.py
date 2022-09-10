# Rules and flair, real-time loaded stuff...
from http import HTTPStatus

from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, respond
from shared.util import is_none_or_empty_string


@router.authorized_route("/reddit/subreddit/rules", method=HttpMethod.GET)
def get_subreddit_rules(context: RequestContext, principal: Principal):
    if is_none_or_empty_string(reddit_account_name := context.query_params["account"]):
        reddit_account_name = None
    if is_none_or_empty_string(subreddit_name := context.query_params["subreddit"]):
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Missing subreddit name")

    controller = get_controller(principal)

    rules = controller.get_subreddit_rules(
        principal, subreddit_name, reddit_account_name
    )

    return respond(HTTPStatus.OK, rules)
