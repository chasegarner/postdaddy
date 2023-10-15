from datetime import datetime
from typing import Literal

from shared.internal_analytics.customers import CustomerAnalyticsManager
from shared.util import DateRange


class AdminController:
    def __init__(self, customer_analytics_manager: CustomerAnalyticsManager):
        self._customer_analytics_manager = customer_analytics_manager

    def get_customer_referrals(
        self,
        *,
        start_date: datetime,
        end_date: datetime,
        source: str | None,
        status: Literal["lead", "conversion"] | None,
        purchase_considered: bool | None,
        campaigns: list[str] | None,
        mediums: list[str] | None,
        countries: list[str] | None,
        continents: list[str] | None,
    ):
        self._customer_analytics_manager.get_sign_ups(
            source=source,
            date_range=DateRange(start_date, end_date),
            status=status,
            purchase_considered=purchase_considered,
            campaigns=campaigns,
            mediums=mediums,
            countries=countries,
            continents=continents,
        )
