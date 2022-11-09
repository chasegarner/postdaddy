from api.request import analytics_request
from api.request.timezone import resolve_timezone
from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/reddit/posts/analytics", method=HttpMethod.GET)
def get_post_analytics(context: RequestContext, principal: Principal):
    controller = get_controller(principal)

    request = analytics_request.validate_get_all_analytics_request(context)
    timezone = resolve_timezone(request.get("localzone"), principal, controller)

    results = controller.get_post_analytics(
        principal,
        timezone,
        request.get("start_date"),
        request.get("end_date"),
        request.get("accounts"),
        request.get("subreddits"),
    )

    return success({"analytics": results})
