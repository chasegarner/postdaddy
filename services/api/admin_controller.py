from typing import Literal

from shared.internal_analytics.customers import CustomerAnalyticsManager
from shared.util import DateRange, get_datetime_from_iso_string


class AdminController:
    def __init__(self, customer_analytics_manager: CustomerAnalyticsManager):
        self._customer_analytics_manager = customer_analytics_manager

    def get_customer_referrals(
        self,
        *,
        start_date: str,
        end_date: str,
        source: str | None,
        status: Literal["lead", "conversion"] | None,
        conversion_considered: bool | None,
        campaigns: list[str] | None,
        mediums: list[str] | None,
        countries: list[str] | None,
        continents: list[str] | None,
    ):
        return self._customer_analytics_manager.get_sign_ups(
            source=source,
            # TODO: There is no validation on start_date and end_date to make sure that they're ISO strings
            date_range=DateRange(
                get_datetime_from_iso_string(start_date),
                get_datetime_from_iso_string(end_date),
            ),
            status=status,
            purchase_considered=conversion_considered,
            campaigns=campaigns,
            mediums=mediums,
            countries=countries,
            continents=continents,
        )
