from api.request import analytics_request
from api.router import get_controller, router, user_operations_controller
from shared.common_routing import resolve_timezone
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/reddit/posts/analytics", method=HttpMethod.GET)
def get_post_analytics(context: RequestContext, principal: Principal):
    controller = get_controller(principal)

    request = analytics_request.validate_get_all_analytics_request(context)
    timezone = resolve_timezone(
        request.get("localzone"),
        user_operations_controller.get_settings(principal.user),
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

    return success(
        {
            "analytics": results,
            "filters": {"account": user_filters},
        }
    )
