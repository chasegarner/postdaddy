from decimal import Decimal
from typing import Literal, NotRequired, TypedDict, cast

from shared import dynamo_expression
from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.internal_analytics.ip_resolver import (
    IpInfoResolver,
    IpResolverError,
    IpUserType,
)
from shared.util import DateRange, get_iso_time_string

_PARTITION_KEY_NAME = "id"
_PRIMARY_SORT_KEY_NAME = "sk"
_GSI2_PARTITION_KEY_NAME = "sk2"
_SIGN_UP_ROW_SORT_KEY_VALUE = "sign-up"


class _AccountDeletedInfo(TypedDict):
    timestamp: str


class _ConversionConsideredInfo(TypedDict):
    times: int | Decimal
    latest_timestamp: str


class _ConversionInfo(TypedDict):
    timestamp: str
    subscription_type: str
    subscription_period: str
    pricing_terms: NotRequired[str]


class _UserLocationData(TypedDict):
    continent: str
    country: str
    city: str
    region: NotRequired[str]
    in_eu: bool
    timezone: str
    is_anonymous: bool
    using_proxy: bool
    user_type: IpUserType


class _ScreenSize(TypedDict):
    width: int | Decimal
    height: int | Decimal


class _SignUpRow(TypedDict):
    # These rows won't change after sign-up
    id: str
    sk: Literal["sign-up"]
    sk2: str  # sign-up#<normalized_source>
    timestamp: str
    source: str
    medium: str | None
    campaign: str | None
    user_agent: str
    ip: str
    language: str
    timezone: str
    screen_size: _ScreenSize | None
    initial_email_address: str
    location: _UserLocationData | None

    # These rows will change over time
    email_address: str
    conversion_considered: _ConversionConsideredInfo | None
    conversion: _ConversionInfo | None
    account_deletion: _AccountDeletedInfo | None


class _UserVisibleInnerSignUpData(TypedDict):
    source: str
    medium: NotRequired[str]
    campaign: NotRequired[str]
    user_agent: str
    ip: str
    language: str
    timezone: str
    screen_size: NotRequired[_ScreenSize]
    location: NotRequired[_UserLocationData]
    initial_email_address: str


class _UserVisibleSignUpRow(TypedDict):
    user_id: str
    email_address: str
    timestamp: str
    sign_up: _UserVisibleInnerSignUpData
    conversion_considered: NotRequired[_ConversionConsideredInfo]
    conversion: NotRequired[_ConversionInfo]
    account_deletion: NotRequired[_AccountDeletedInfo]


# class _AccountDeletionRow(TypedDict):
#     id: Literal["account-deletion"]
#     sk: str
#     timestamp: str


class CustomerAnalyticsManager:
    def __init__(
        self,
        customer_analytics_table_adapter: DynamoAdapter,
        ip_info_resolver: IpInfoResolver,
    ):
        self._table_adapter = customer_analytics_table_adapter
        self._ip_info_resolver = ip_info_resolver

    def add_sign_up(
        self,
        *,
        user_id: str,
        source: str | None,
        medium: str | None,
        campaign: str | None,
        email_address: str,
        user_agent: str,
        ip: str,
        language: str,
        timezone: str,
        screen_x: int,
        screen_y: int,
    ):
        creation_date = get_iso_time_string()

        try:
            ip_info = self._ip_info_resolver.get_full_info_for_ip(ip)
        except IpResolverError:
            location = None
        else:
            try:
                region = ip_info["subdivisions"][0]["names"]["en"]
            except IndexError:
                region = None

            using_proxy = (
                ip_info["traits"].get("is_public_proxy", False)
                or ip_info["traits"].get("is_residential_proxy", False)
                or False
            )

            location: _UserLocationData | None = {
                "continent": ip_info["continent"]["code"].lower(),
                "country": ip_info["country"]["iso_code"].lower(),
                "city": ip_info["city"].get("names", {}).get("en", ""),
                "in_eu": ip_info["country"].get("is_in_european_union", False),
                "is_anonymous": ip_info["traits"].get("is_anonymous", False),
                "user_type": ip_info["traits"]["user_type"],
                "timezone": ip_info["location"]["time_zone"],
                "using_proxy": using_proxy,
            }

            if region:
                location["region"] = region

        sign_up_record: _SignUpRow = {
            _PARTITION_KEY_NAME: user_id,
            _PRIMARY_SORT_KEY_NAME: _SIGN_UP_ROW_SORT_KEY_VALUE,
            _GSI2_PARTITION_KEY_NAME: f"{_SIGN_UP_ROW_SORT_KEY_VALUE}#{source}",
            "timestamp": creation_date,
            "source": source or "direct",
            "medium": medium.lower() if medium else None,
            "campaign": campaign.lower() if campaign else None,
            "user_agent": user_agent,
            "ip": ip,
            "language": language,
            "timezone": timezone,
            "screen_size": {"width": screen_x, "height": screen_y},
            "initial_email_address": email_address,
            "location": location,
            "email_address": email_address,
            "account_deletion": None,
            "conversion": None,
            "conversion_considered": None,
        }

        self._table_adapter.write(sign_up_record)

    def get_sign_up_for_user(self, user_id: str):
        row = self._table_adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": user_id},
            {"name": _PRIMARY_SORT_KEY_NAME, "value": _SIGN_UP_ROW_SORT_KEY_VALUE},
        )
        row = cast(_SignUpRow | None, row)

        if row is None:
            return None

        return _make_user_visible_sign_up_info(row)

    def get_sign_ups(
        self,
        *,
        source: str | None = None,
        date_range: DateRange | None = None,
        status: Literal["lead", "conversion"] | None = None,
        purchase_considered: bool | None = None,
        campaigns: list[str] | None = None,
        mediums: list[str] | None = None,
        countries: list[str] | None = None,
        continents: list[str] | None = None,
    ):
        filters: list[dynamo_expression.Expression] = []

        if status:
            if status == "conversion":
                filters.append(dynamo_expression.NeExpression("conversion", None))
            else:
                filters.append(dynamo_expression.EqExpression("conversion", None))

        if purchase_considered:
            if purchase_considered is True:
                filters.append(
                    dynamo_expression.EqExpression("purchase_considered", True)
                )
            elif purchase_considered is False:
                filters.append(
                    dynamo_expression.EqExpression("purchase_considered", False)
                )

        if campaigns:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("campaign", campaign.lower())
                        for campaign in campaigns
                    ]
                )
            )

        if mediums:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("medium", medium.lower())
                        for medium in mediums
                    ]
                )
            )

        if countries:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("country", country.lower())
                        for country in countries
                    ]
                )
            )

        if continents:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression("continent", continent.lower())
                        for continent in continents
                    ]
                )
            )

        if source is None:
            query_args = QueryArgsBuilder(
                {"name": _PRIMARY_SORT_KEY_NAME, "value": _SIGN_UP_ROW_SORT_KEY_VALUE},
                index_name="ByType",
                filter=dynamo_expression.AndExpression(filters) if filters else None,
            )
        else:
            query_args = QueryArgsBuilder(
                {
                    "name": _GSI2_PARTITION_KEY_NAME,
                    "value": f"{_SIGN_UP_ROW_SORT_KEY_VALUE}#{source}",
                },
                index_name="ByCompoundType",
                filter=dynamo_expression.AndExpression(filters) if filters else None,
            )

        if date_range:
            start_date, end_date = date_range.get_iso_dates_exclusive()
            args = query_args.between("timestamp", start_date, end_date)
        else:
            args = query_args.all()

        items = self._table_adapter.query_all(args)

        items = cast(list[_SignUpRow], items)

        return [_make_user_visible_sign_up_info(row) for row in items]

    def update_email_address_for_user_id(self, user_id: str, new_email_address: str):
        pass

    def mark_visit_to_purchase_page(self, user_id: str):
        pass

    def mark_user_as_converted(self, user_id: str):
        pass

    def mark_user_as_deleted(self, user_id: str):
        pass


def _make_user_visible_sign_up_info(row: _SignUpRow):
    data: _UserVisibleSignUpRow = {
        "timestamp": row["timestamp"],
        "user_id": row["id"],
        "email_address": row["email_address"],
        "sign_up": {
            "ip": row["ip"],
            "source": row["source"],
            "timezone": row["timezone"],
            "language": row["language"],
            "user_agent": row["user_agent"],
            "initial_email_address": row["initial_email_address"],
        },
    }

    if location := row["location"]:
        data["sign_up"]["location"] = location

    if campaign := row["campaign"]:
        data["sign_up"]["campaign"] = campaign

    if medium := row["medium"]:
        data["sign_up"]["medium"] = medium

    if screen_size := row["screen_size"]:
        data["sign_up"]["screen_size"] = screen_size

    if conversion := row["conversion"]:
        data["conversion"] = conversion

    if conversion_considered := row["conversion_considered"]:
        data["conversion_considered"] = conversion_considered

    if account_deletion := row["account_deletion"]:
        data["account_deletion"] = account_deletion

    return data
