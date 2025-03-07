from http import HTTPStatus

from litestar import Request, get

from api.request import analytics_request
from api.router import controller, get_principal, user_operations_controller
from shared.common_routing import resolve_timezone
from shared.routing import success


# @router.authorized_route("/reddit/posts/analytics", method=HttpMethod.GET)
@get("/reddit/posts/analytics", status_code=HTTPStatus.OK)
async def get_post_analytics(request: Request):
    principal = get_principal(request)
    data = analytics_request.validate_get_all_analytics_request(request.query_params)
    timezone = resolve_timezone(
        data.get("localzone"),
        user_operations_controller.get_settings(principal.user),
    )

    results = controller.get_post_analytics(
        principal,
        target_timezone=timezone,
        start_date=data["start_date"],
        end_date=data["end_date"],
        accounts=data.get("accounts"),
        subreddits=data.get("subreddits"),
        include_deleted=data.get("include_deleted", True),
    )
    user_filters = controller.get_account_filters(principal, None)

    return success(
        {
            "analytics": results,
            "filters": {"account": user_filters},
        }
    )


ROUTES = (get_post_analytics,)
