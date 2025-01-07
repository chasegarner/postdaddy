from decimal import Decimal
import logging
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from shared import dynamo_expression
from shared.alerts import send_alert
from shared.config import PaymentPeriod, PricingCategories, SubscriptionTypeLiteral
from shared.date import DateRange
from shared.dynamo import ConditionError, DynamoAdapter, QueryArgsBuilder
from shared.internal_analytics.ip_resolver import (
    AttentionRequiredError,
    IpInfoResolver,
    IpResolverError,
    IpUserType,
)

logger: Final = logging.getLogger(__name__)

_PARTITION_KEY_NAME: Final = "id"
_PRIMARY_SORT_KEY_NAME: Final = "sk"
_GSI2_PARTITION_KEY_NAME: Final = "sk2"
_SIGN_UP_ROW_SORT_KEY_VALUE: Final = "sign-up"


class _AccountDeletedInfo(TypedDict):
    timestamp: ReadOnly[str]


class _ConversionConsideredInfo(TypedDict):
    times: ReadOnly[int | Decimal]
    latest_timestamp: ReadOnly[str | None]


class _ConversionInfo(TypedDict):
    timestamp: ReadOnly[str]
    plan: ReadOnly[SubscriptionTypeLiteral]
    period: ReadOnly[PaymentPeriod]
    category: ReadOnly[PricingCategories]


class _UserLocationData(TypedDict):
    continent: ReadOnly[str]
    country: ReadOnly[str]
    city: ReadOnly[str]
    region: ReadOnly[str | None]
    in_eu: ReadOnly[bool]
    timezone: ReadOnly[str]
    is_anonymous: ReadOnly[bool]
    using_proxy: ReadOnly[bool]
    user_type: ReadOnly[IpUserType]


class _ScreenSize(TypedDict):
    width: ReadOnly[int | Decimal]
    height: ReadOnly[int | Decimal]
    ratio: ReadOnly[int | Decimal]


class _SignUpRow(TypedDict):
    # These rows won't change after sign-up
    id: ReadOnly[str]
    sk: ReadOnly[Literal["sign-up"]]
    sk2: ReadOnly[str]  # sign-up#<normalized_source>
    timestamp: ReadOnly[str]
    initial_email_address: ReadOnly[str]
    using_social: ReadOnly[bool]
    marketing_opt_in: ReadOnly[bool]

    # From cookie generated on the homepage
    source: ReadOnly[str]
    medium: ReadOnly[str | None]
    campaign: ReadOnly[str | None]
    term: ReadOnly[str | None]
    language: ReadOnly[str | None]
    timezone: ReadOnly[str | None]
    screen_size: ReadOnly[_ScreenSize | None]

    # From HTTP headers during sign-up
    user_agent: ReadOnly[str | None]
    ip: ReadOnly[str]

    # Info derived from IP address
    location: ReadOnly[_UserLocationData | None]

    # These rows will change over time
    email_address: ReadOnly[str]
    conversion_considered: ReadOnly[_ConversionConsideredInfo]
    conversion: ReadOnly[_ConversionInfo | None]
    account_deletion: ReadOnly[_AccountDeletedInfo | None]


class _UserVisibleInnerSignUpData(TypedDict):
    source: ReadOnly[str]
    medium: NotRequired[str]  # Whitelisted
    campaign: NotRequired[str]  # Whitelisted
    term: NotRequired[str]  # Whitelisted
    user_agent: NotRequired[str]  # Whitelisted
    ip: ReadOnly[str]
    language: NotRequired[str]  # Whitelisted
    timezone: NotRequired[str]  # Whitelisted
    screen_size: NotRequired[_ScreenSize]  # Whitelisted
    location: NotRequired[_UserLocationData]  # Whitelisted
    initial_email_address: ReadOnly[str]
    marketing_opt_in: ReadOnly[bool]
    using_social: ReadOnly[bool]


class _UserVisibleSignUpRow(TypedDict):
    user_id: ReadOnly[str]
    email_address: ReadOnly[str]
    timestamp: ReadOnly[str]
    sign_up: ReadOnly[_UserVisibleInnerSignUpData]
    conversion_considered: NotRequired[_ConversionConsideredInfo]  # Whitelisted
    conversion: NotRequired[_ConversionInfo]  # Whitelisted
    account_deletion: NotRequired[_AccountDeletedInfo]  # Whitelisted


# class _AccountDeletionRow(TypedDict):
#     id: ReadOnly[Literal["account-deletion"]]
#     sk: ReadOnly[str]
#     timestamp: ReadOnly[str]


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
        using_social: bool,
        marketing_opt_in: bool,
        source: str | None,
        medium: str | None,
        campaign: str | None,
        term: str | None,
        email_address: str,
        user_agent: str | None,
        ip: str,
        language: str | None,
        timezone: str | None,
        screen_x: int | None,
        screen_y: int | None,
        pixel_ratio: int | None,
        creation_timestamp: str,
    ):
        try:
            ip_info = self._ip_info_resolver.get_full_info_for_ip(ip)
        except AttentionRequiredError:
            send_alert(
                "Failed to obtain sign-up user location information; payment may be required to a 3rd party service"
            )
            location = None
        except IpResolverError:
            location = None
        else:
            try:
                subdivision = ip_info["subdivisions"][0]
            except IndexError:
                region = None
            else:
                subdivision_names = subdivision.get("names")
                if subdivision_names is None:
                    region = None
                else:
                    region = subdivision_names["en"]

            using_proxy = (
                ip_info["traits"].get("is_public_proxy", False)
                or ip_info["traits"].get("is_residential_proxy", False)
                or False
            )

            location: _UserLocationData | None = {
                "continent": ip_info["continent"]["code"].upper(),
                "country": ip_info["country"]["iso_code"].upper(),
                "city": ip_info["city"].get("names", {}).get("en", ""),
                "in_eu": ip_info["country"].get("is_in_european_union", False),
                "is_anonymous": ip_info["traits"].get("is_anonymous", False),
                "user_type": ip_info["traits"]["user_type"],
                "timezone": ip_info["location"]["time_zone"],
                "using_proxy": using_proxy,
                "region": region,
            }

        source_value = source.lower() if source is not None else "direct"

        if (
            screen_x is not None
            and screen_y is not None
            and pixel_ratio is not None
            and screen_x > 0
            and screen_y > 0
            and pixel_ratio > 0
        ):
            screen_size: _ScreenSize | None = {
                "width": screen_x,
                "height": screen_y,
                "ratio": pixel_ratio,
            }
        else:
            screen_size = None

        sign_up_record: _SignUpRow = {
            _PARTITION_KEY_NAME: user_id,
            _PRIMARY_SORT_KEY_NAME: _SIGN_UP_ROW_SORT_KEY_VALUE,
            _GSI2_PARTITION_KEY_NAME: f"{_SIGN_UP_ROW_SORT_KEY_VALUE}#{source_value}",
            "timestamp": creation_timestamp,
            "marketing_opt_in": marketing_opt_in,
            "using_social": using_social,
            "source": source_value,
            "medium": medium.lower() if medium else None,
            "campaign": campaign.lower() if campaign else None,
            "term": term,
            "user_agent": user_agent,
            "ip": ip,
            "language": language,
            "timezone": timezone,
            "screen_size": screen_size,
            "initial_email_address": email_address.lower(),
            "location": location,
            "email_address": email_address.lower(),
            "account_deletion": None,
            "conversion": None,
            "conversion_considered": {"latest_timestamp": None, "times": 0},
        }

        self._table_adapter.write(sign_up_record)

    def get_sign_up_for_user(self, user_id: str):
        row = self._table_adapter.read(
            {"name": _PARTITION_KEY_NAME, "value": user_id.lower()},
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

        if purchase_considered is not None:
            if purchase_considered is True:
                filters.append(
                    dynamo_expression.GtExpression("conversion_considered.times", 0)
                )
            elif purchase_considered is False:
                filters.append(
                    dynamo_expression.LteExpression("conversion_considered.times", 0)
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
                        dynamo_expression.EqExpression(
                            "location.country", country.upper()
                        )
                        for country in countries
                    ]
                )
            )

        if continents:
            filters.append(
                dynamo_expression.OrExpression(
                    [
                        dynamo_expression.EqExpression(
                            "location.continent", continent.upper()
                        )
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
        try:
            self._table_adapter.update(
                {"name": _PARTITION_KEY_NAME, "value": user_id},
                {"name": _PRIMARY_SORT_KEY_NAME, "value": _SIGN_UP_ROW_SORT_KEY_VALUE},
                {"email_address": new_email_address.lower()},
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to update a user's email address on a sign up record because the sign up record does not exist; user %s (%s)",
                user_id,
                new_email_address,
            )

    def mark_visit_to_purchase_page(self, user_id: str, timestamp: str):
        # TODO: I should be able to do both of these in a single operation
        try:
            self._table_adapter.update_if(
                {"name": _PARTITION_KEY_NAME, "value": user_id},
                sort_key={
                    "name": _PRIMARY_SORT_KEY_NAME,
                    "value": _SIGN_UP_ROW_SORT_KEY_VALUE,
                },
                values_to_update={
                    "conversion_considered": {"latest_timestamp": timestamp}
                },
                condition=dynamo_expression.EqExpression("conversion", None),
                strict_update=True,
                merge_maps=True,
            )
        except ConditionError:
            logger.exception(
                "Failed mark a visit to the conversion page for user %s at %s",
                user_id,
                timestamp,
            )
        else:
            self._table_adapter.increment(
                {"name": _PARTITION_KEY_NAME, "value": user_id},
                {"name": _PRIMARY_SORT_KEY_NAME, "value": _SIGN_UP_ROW_SORT_KEY_VALUE},
                "conversion_considered.times",
            )

    def mark_user_as_converted(
        self,
        user_id: str,
        *,
        subscription_category: PricingCategories,
        subscription_plan: SubscriptionTypeLiteral,
        subscription_period: PaymentPeriod,
        timestamp: str,
    ):
        conversion_info: _ConversionInfo = {
            "timestamp": timestamp,
            "category": subscription_category,
            "plan": subscription_plan,
            "period": subscription_period,
        }

        try:
            self._table_adapter.update_if(
                {"name": _PARTITION_KEY_NAME, "value": user_id},
                sort_key={
                    "name": _PRIMARY_SORT_KEY_NAME,
                    "value": _SIGN_UP_ROW_SORT_KEY_VALUE,
                },
                values_to_update={"conversion": conversion_info},
                condition=dynamo_expression.EqExpression("conversion", None),
                strict_update=True,
            )
        except ConditionError:
            logger.error(
                "Failed to mark a sign-up as converted because the sign up record does not exist; user %s",
                user_id,
            )

    def mark_user_as_deleted(self, user_id: str, timestamp: str):
        # TODO (PD-297): Hook this up to account deletion
        deletion_info: _AccountDeletedInfo = {"timestamp": timestamp}
        try:
            self._table_adapter.update(
                {"name": _PARTITION_KEY_NAME, "value": user_id},
                {"name": _PRIMARY_SORT_KEY_NAME, "value": _SIGN_UP_ROW_SORT_KEY_VALUE},
                {"account_deletion": deletion_info},
                strict_update=True,
            )
        except ConditionError:
            logger.exception(
                "Failed to add account deletion info to a user's sign up record because the sign up record does not exist; user %s",
                user_id,
            )


def _make_user_visible_sign_up_info(row: _SignUpRow):
    data: _UserVisibleSignUpRow = {
        "timestamp": row["timestamp"],
        "user_id": row["id"],
        "email_address": row["email_address"],
        "sign_up": {
            "ip": row["ip"],
            "source": row["source"],
            "initial_email_address": row["initial_email_address"],
            "marketing_opt_in": row["marketing_opt_in"],
            "using_social": row["using_social"],
        },
    }

    if location := row["location"]:
        data["sign_up"]["location"] = location

    if campaign := row["campaign"]:
        data["sign_up"]["campaign"] = campaign

    if medium := row["medium"]:
        data["sign_up"]["medium"] = medium

    if term := row["term"]:
        data["sign_up"]["term"] = term

    if user_agent := row["user_agent"]:
        data["sign_up"]["user_agent"] = user_agent

    if timezone := row["timezone"]:
        data["sign_up"]["timezone"] = timezone

    if language := row["language"]:
        data["sign_up"]["language"] = language

    if screen_size := row["screen_size"]:
        data["sign_up"]["screen_size"] = screen_size

    if conversion := row["conversion"]:
        data["conversion"] = conversion

    if row["conversion_considered"]["times"] > 0:
        data["conversion_considered"] = row["conversion_considered"]

    if account_deletion := row["account_deletion"]:
        data["account_deletion"] = account_deletion

    return data
