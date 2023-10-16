from http import HTTPStatus
from typing import Literal, NotRequired, TypedDict

from api.router import admin_controller, router
from shared.principal import AuthenticatedPrincipal, Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


def _is_admin(principal: AuthenticatedPrincipal):
    return principal.user.admin


class _GetCustomerReferralsRequest(TypedDict):
    start_date: str
    end_date: str
    source: NotRequired[str]
    status: NotRequired[Literal["lead", "conversion"]]
    conversion_considered: NotRequired[bool]
    campaigns: NotRequired[list[str]]
    mediums: NotRequired[list[str]]
    countries: NotRequired[list[str]]
    continents: NotRequired[list[str]]


# This is a POST request because it's more difficult to handle lists in query strings
@router.authorized_route(
    "/admin/internal_analytics/referrals", method=HttpMethod.POST, authorizer=_is_admin
)
def get_customer_referrals(context: RequestContext, principal: Principal):
    request = trycast(_GetCustomerReferralsRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid referrals request")

    # controller = get_controller(principal)

    # TODO: Test behavior for non-admin user
    # TODO: Move grant/revoke complimentary subscription methods to AdminController
    # TODO: Update email address when a user changes it
    # TODO: Construct Dynamo query expression_attribute_names and expression_attribute_values in QueryOptArgs
    # TODO: Test queries throughout PostDaddy to make sure that logic changes didn't break any queries
    # TODO: Make sure that new ISO date implementation didn't break anything

    results = admin_controller.get_customer_referrals(
        start_date=request["start_date"],
        end_date=request["end_date"],
        source=request.get("source"),
        status=request.get("status"),
        conversion_considered=request.get("conversion_considered"),
        campaigns=request.get("campaigns"),
        mediums=request.get("mediums"),
        countries=request.get("countries"),
        continents=request.get("continents"),
    )

    return success({"results": results})
