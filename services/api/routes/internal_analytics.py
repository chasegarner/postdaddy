from http import HTTPStatus
from typing import Literal, NotRequired, ReadOnly, TypedDict

from api.router import admin_controller, router
from shared.common_routing import is_admin
from shared.principal import Principal
from shared.routing import ErrorResponse, HttpMethod, RequestContext, success
from shared.tc import trycast


class _GetCustomerReferralsRequest(TypedDict):
    start_date: ReadOnly[str]
    end_date: ReadOnly[str]
    source: ReadOnly[NotRequired[str]]
    status: ReadOnly[NotRequired[Literal["lead", "conversion"]]]
    conversion_considered: ReadOnly[NotRequired[bool]]
    campaigns: ReadOnly[NotRequired[list[str]]]
    mediums: ReadOnly[NotRequired[list[str]]]
    countries: ReadOnly[NotRequired[list[str]]]
    continents: ReadOnly[NotRequired[list[str]]]


# This is a POST request because it's more difficult to handle lists in query strings
@router.authorized_route(
    "/admin/internal_analytics/referrals", method=HttpMethod.POST, authorizer=is_admin
)
def get_customer_referrals(context: RequestContext, _principal: Principal):
    request = trycast(_GetCustomerReferralsRequest, context.body)

    if not request:
        raise ErrorResponse(HTTPStatus.BAD_REQUEST, "Invalid referrals request")

    # controller = get_controller(principal)

    # TODO: Test queries throughout PostDaddy to make sure that logic changes didn't break any queries
    # TODO: Make sure that new ISO date implementation didn't break anything
    # TODO: Record rows for conversions/chargebacks/refunds etc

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
