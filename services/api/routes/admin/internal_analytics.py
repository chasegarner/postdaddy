from http import HTTPStatus
from typing import Final, Literal, TypedDict

from litestar import Request, post
from msgspec import Struct

from api.model import SuccessResponse
from api.router import admin_controller, get_principal
from shared.common_routing import is_admin
from shared.internal_analytics.customers import CustomerSignUpData
from shared.routing import ErrorResponse


class _GetCustomerReferralsRequest(Struct, frozen=True):
    start_date: str
    end_date: str
    source: str | None = None
    status: Literal["lead", "conversion"] | None = None
    conversion_considered: bool | None = None
    campaigns: list[str] | None = None
    mediums: list[str] | None = None
    countries: list[str] | None = None
    continents: list[str] | None = None


class GetCustomerSignUpInfoResponse(TypedDict):
    results: list[CustomerSignUpData]


# This is a POST request because it's more difficult to handle lists in query strings
@post("/admin/internal_analytics/referrals")
async def get_customer_referrals(
    request: Request, data: _GetCustomerReferralsRequest
) -> SuccessResponse[GetCustomerSignUpInfoResponse]:
    principal: Final = get_principal(request)
    if not is_admin(principal):
        raise ErrorResponse(HTTPStatus.UNAUTHORIZED, "Not authorized.")

    # TODO: Test queries throughout PostDaddy to make sure that logic changes didn't break any queries
    # TODO: Make sure that new ISO date implementation didn't break anything
    # TODO: Record rows for conversions/chargebacks/refunds etc

    results = admin_controller.get_customer_referrals(
        start_date=data.start_date,
        end_date=data.end_date,
        source=data.source,
        status=data.status,
        conversion_considered=data.conversion_considered,
        campaigns=data.campaigns,
        mediums=data.mediums,
        countries=data.countries,
        continents=data.continents,
    )

    return SuccessResponse(data={"results": results})


ROUTES = (get_customer_referrals,)
