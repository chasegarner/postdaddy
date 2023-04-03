from api.request import analytics_request
from api.router import get_controller, router
from shared.common_routing import resolve_timezone
from shared.post_model import LifecycleStatus
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/reddit/posts/analytics", method=HttpMethod.GET)
def get_post_analytics(context: RequestContext, principal: Principal):
    controller = get_controller(principal)

    request = analytics_request.validate_get_all_analytics_request(context)
    timezone = resolve_timezone(
        request.get("localzone"), controller.get_base_settings(principal)
    )

    results = controller.get_post_analytics(
        principal,
        timezone,
        request["start_date"],
        request["end_date"],
        request.get("accounts"),
        request.get("subreddits"),
    )
    user_filters = controller.get_account_filters(principal, None)
    subreddit_filters = controller.get_recent_subreddit_filter_autocompletions(
        principal, status=LifecycleStatus.COMPLETED, limit=15
    )

    return success(
        {
            "analytics": results,
            "filters": {"account": user_filters, "subreddit": subreddit_filters},
        }
    )


@router.authorized_route(
    "/reddit/posts/analytics/subreddits/autocomplete", method=HttpMethod.GET
)
def get_subreddit_autocompletions(context: RequestContext, principal: Principal):
    request = analytics_request.validate_subreddit_autocomplete_request(context)

    controller = get_controller(principal)
    subreddits = controller.get_subreddit_filter_autocompletions(
        principal, request["query"], status=LifecycleStatus.COMPLETED, limit=15
    )

    return success({"subreddit": subreddits})
