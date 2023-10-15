from http import HTTPStatus
from typing import NotRequired, TypedDict

from api.router import router

# from shared.common_routing import resolve_timezone
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


def _is_admin(principal: AuthenticatedPrincipal):
    return principal.user.admin


class _GetCustomerReferralsRequest(TypedDict):
    localzone: NotRequired[str]
    start_date: str
    end_date: str


@router.authorized_route(
    "/admin/internal_analytics/referrals", method=HttpMethod.GET, authorizer=_is_admin
)
def get_customer_referrals(context: RequestContext, principal: Principal):
    request = trycast(_GetCustomerReferralsRequest, context.query_params)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid referrals request")

    # controller = get_controller(principal)

    # timezone = resolve_timezone(
    #     request.get("localzone"), controller.get_base_settings(principal)
    # )

    # TODO: Incorporate timezone
    # TODO: Remove keys from referral rows, eg: make human-friendly
    # TODO: Test behavior for non-admin user
    # TODO: Move grant/revoke complimentary subscription methods to AdminController

    # admin_controller.get_customer_referrals()

    # controller.get_referrals

    # return success(
    #     {
    #         "analytics": results,
    #         "filters": {"account": user_filters},
    #     }
    # )

    return success()
