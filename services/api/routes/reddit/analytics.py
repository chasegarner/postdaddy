from api.request import analytics_request
from api.router import controller, router, user_operations_controller
from shared.common_routing import resolve_timezone
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/reddit/posts/analytics", method=HttpMethod.GET)
def get_post_analytics(context: RequestContext, principal: Principal):
    request = analytics_request.validate_get_all_analytics_request(context)
    timezone = resolve_timezone(
        request.get("localzone"),
        user_operations_controller.get_settings(principal.user),
    )

    results = controller.get_post_analytics(
        principal,
        target_timezone=timezone,
        start_date=request["start_date"],
        end_date=request["end_date"],
        accounts=request.get("accounts"),
        subreddits=request.get("subreddits"),
        include_deleted=request.get("include_deleted", True),
    )
    user_filters = controller.get_account_filters(principal, None)

    return success(
        {
            "analytics": results,
            "filters": {"account": user_filters},
        }
    )
