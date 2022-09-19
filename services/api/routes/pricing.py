from http import HTTPStatus
from typing import TypedDict

from api.request import teams_request
from api.router import require_verified_email, router, user_controller
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, respond, success


@router.route("/subscription/pricing", method=HttpMethod.GET)
def get_subscription_pricing(context: RequestContext):
    sale = False
    if sale:
        sale_data = {
            "sale": {
                "title": "...",
                "description": "...",
                "end_date": "...",
                "timezone": "...",
            }
        }
    else:
        sale_data = {}
    return success(
        {
            "single_user": {"personal": "...", "premium": "..."},
            "business": {"small_business": "", "enterprise": "..."},
            **sale_data,
        }
    )
