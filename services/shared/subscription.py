from datetime import datetime, timezone
from dateutil.relativedelta import relativedelta
from decimal import Decimal
from enum import Enum
from typing import Any, Literal, Optional, TypedDict, Union, cast

from shared.config import PaymentPeriod as SubscriptionPeriod
from shared.dynamo import DynamoAdapter
from shared.error import InvalidInputError, PreconditionError
from shared.util import get_datetime_from_iso_string, get_iso_time_string, now


_SUBSCRIPTION_KEY = "subscription"
_FREE_PERSONAL_POST_COUNT = 5


class PersonalSubscriptionTypes(str, Enum):
    NONE = "none"
    BASIC = "personal"
    PREMIUM = "premium"
    UNLIMITED = "unlimited"


class TeamSubscriptionTypes(str, Enum):
    NONE = "team-none"
    SMALL_BUSINESS = "small_business"
    ENTERPRISE = "enterprise"


SubscriptionType = Union[PersonalSubscriptionTypes, TeamSubscriptionTypes]


class BasicCardPaymentInfo(TypedDict):
    brand: str
    country: str
    last4: str
    wallet_type: Optional[str]
    expiry_month: int
    expiry_year: int


class Amount(TypedDict):
    currency: str
    value: Union[int, Decimal]


class _SubscriptionRow(TypedDict):
    id: str
    composite_key: Literal["subscription"]
    stripe_id: str
    owner: str
    expiry_date: str
    tier: SubscriptionType
    period: SubscriptionPeriod
    canceled: bool
    amount: Amount
    card_info: Optional[BasicCardPaymentInfo]


class Subscription:
    def __init__(
        self,
        *,
        principal_id: str,
        type_: SubscriptionType,
        expiry_date: str,
        personal: bool,
        canceled: bool,
        period: Optional[SubscriptionPeriod],
        amount: Optional[int],
        currency: Optional[str],
    ):
        self._owner = principal_id
        self._type = type_
        self._expiry_date = expiry_date
        self._personal = personal
        self._canceled = canceled
        self._period = period
        self._amount = amount or 0
        self._currency = currency or "usd"

    @property
    def type(self):
        return self._type

    @property
    def price(self):
        return {
            "value": self._amount,
            "currency": self._currency,
        }

    @property
    def reddit_account_connection_limit(self):
        return _SUBSCRIPTION_PROPERTIES[self._type]["reddit_account_connection_limit"]

    @property
    def expiry_date(self):
        return self._expiry_date

    @property
    def period(self):
        return self._period

    # @property
    # def properties(self):
    #     return _SUBSCRIPTION_PROPERTIES[self._type]

    def is_personal(self):
        return self._personal

    def is_canceled(self):
        return self._canceled

    def is_active(self):
        return True  # This is temporary for limit testing.
        if self._type not in [
            PersonalSubscriptionTypes.NONE,
            TeamSubscriptionTypes.NONE,
        ]:
            expiry_time = get_datetime_from_iso_string(self._expiry_date)
            return expiry_time < datetime.utcnow().replace(tzinfo=timezone.utc)
        return False

    def is_free_subscription(self):
        return self.type is PersonalSubscriptionTypes.NONE

    def get_post_limit(self):
        if not self.is_active():
            return _FREE_PERSONAL_POST_COUNT if self.is_personal() else 0
        return _SUBSCRIPTION_PROPERTIES[self._type]["monthly_post_limit"]

    def has_content_manager_access(self):
        if self.is_personal():
            return self.is_active() and self.type not in [
                PersonalSubscriptionTypes.NONE,
                PersonalSubscriptionTypes.BASIC,
            ]
        else:
            return True


class SubscriptionManager:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
    ):
        self._data_handle = table_adapter

    def write_subscription(
        self,
        *,
        principal_id: str,
        stripe_subscription_id: str,
        type: SubscriptionType,
        duration: SubscriptionPeriod,
        amount: int,
        currency: str,
    ):
        if type in {PersonalSubscriptionTypes.NONE, TeamSubscriptionTypes.NONE}:
            return self._delete_subscription(principal_id)
        return self._write_subscription(
            principal_id,
            stripe_subscription_id,
            type,
            duration,
            amount,
            currency,
        )

    def _write_subscription(
        self,
        principal_id: str,
        stripe_subscription_id: str,
        type: SubscriptionType,
        duration: SubscriptionPeriod,
        amount: int,
        currency: str,
    ):
        subscription_row: _SubscriptionRow = {
            "id": principal_id,
            "composite_key": _SUBSCRIPTION_KEY,
            "expiry_date": _compute_expiry_date_string(0, duration),
            "tier": type,
            "canceled": False,
            "stripe_id": stripe_subscription_id,
            "period": duration,
            "owner": principal_id,
            "card_info": None,
            "amount": {
                "value": amount,
                "currency": currency,
            },
        }
        self._data_handle.write(subscription_row)

    def _delete_subscription(self, principal_id: str):
        self._data_handle.delete(
            {"name": "id", "value": principal_id},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
        )

    def update_subscription_end_date(
        self,
        stripe_subscription_id: str,
    ):
        existing_subscription = self._get_subscription_row_from_stripe_id(
            stripe_subscription_id
        )
        self._data_handle.update(
            {"name": "id", "value": existing_subscription["id"]},
            {"name": "composite_key", "value": existing_subscription["composite_key"]},
            {
                "expiry_date": _compute_expiry_date_string(
                    0, existing_subscription["period"]
                ),
            },
        )

    def update_subscription_card_info(
        self,
        subscription_id: str,
        *,
        brand: str,
        last4: str,
        expiry_month: int,
        expiry_year: int,
        country: str,
        wallet_type: Optional[str],
    ):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        card_info: BasicCardPaymentInfo = {
            "brand": brand,
            "last4": last4,
            "expiry_month": expiry_month,
            "expiry_year": expiry_year,
            "country": country,
            "wallet_type": wallet_type,
        }
        self._data_handle.update(
            {"name": "id", "value": subscription_row["id"]},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            {"card_info": card_info},
        )

    def get_subscription(self, principal_id: str):
        is_team = principal_id.startswith("t")
        subscription_row = self._get_subscription_row(principal_id)
        if not subscription_row:
            return None

        return Subscription(
            principal_id=principal_id,
            type_=subscription_row["tier"],
            expiry_date=subscription_row["expiry_date"],
            personal=not is_team,
            canceled=subscription_row["canceled"],
            period=subscription_row["period"],
            amount=int(subscription_row["amount"]["value"]),
            currency=subscription_row["amount"]["currency"],
        )

    def get_subscription_or_default(self, principal_id: str):
        is_team = principal_id.startswith("t")
        subscription_row = self._get_subscription_row(principal_id)
        if not subscription_row:
            return Subscription(
                principal_id=principal_id,
                type_=TeamSubscriptionTypes.NONE
                if is_team
                else PersonalSubscriptionTypes.NONE,
                expiry_date="",
                personal=not is_team,
                canceled=False,
                period=None,
                amount=None,
                currency=None,
            )

        return Subscription(
            principal_id=principal_id,
            type_=subscription_row["tier"],
            expiry_date=subscription_row["expiry_date"],
            personal=not is_team,
            canceled=subscription_row["canceled"],
            period=subscription_row["period"],
            amount=int(subscription_row["amount"]["value"]),
            currency=subscription_row["amount"]["currency"],
        )

    def _get_subscription_row(self, principal_id: str):
        subscription_row = self._data_handle.read(
            {"name": "id", "value": principal_id},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
        )
        return cast(Optional[_SubscriptionRow], subscription_row)

    def get_stripe_subscription_id(self, principal_id: str):
        row = self._get_subscription_row(principal_id)
        if not row:
            return None
        return row["stripe_id"]

    def change_subscription(
        self,
        principal_id: str,
        new_tier: SubscriptionType,
        new_period: SubscriptionPeriod,
        amount: int,
        currency: str,
    ):
        # TODO: If a customer changes their subscription, make sure that canceled is reset to False if they previously canceled
        existing_subscription = self._get_subscription_row(principal_id)

        if not existing_subscription:
            raise PreconditionError(
                "No subscription found for principal %s", principal_id
            )

        updates: dict[str, Any] = {
            "tier": new_tier,
            "period": new_period,
            "amount": {
                "value": amount,
                "currency": currency,
            },
        }

        if existing_subscription["period"] != new_period:
            updates["expiry_date"] = _compute_expiry_date_string(0, new_period)
        self._data_handle.update(
            {"name": "id", "value": principal_id},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            updates,
        )

    def cancel_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        self._data_handle.update(
            {"name": "id", "value": subscription_row["id"]},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            {"canceled": True},
        )

    def restore_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        self._data_handle.update(
            {"name": "id", "value": subscription_row["id"]},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            {"canceled": False},
        )

    def _get_subscription_row_from_stripe_id(self, subscription_id: str):
        subscription_row = self._data_handle.read_from_index(
            index_name="ByStripeId",
            partition_key={"name": "stripe_id", "value": subscription_id},
            sort_key={"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            type_=_SubscriptionRow,
        )
        if not subscription_row:
            raise InvalidInputError(
                f'Could not find a subscription row for subscription id: "{subscription_id}"'
            )
        return subscription_row

    def delete_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        self._data_handle.delete(
            {"name": "id", "value": subscription_row["id"]},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
        )
        subscription_row = cast(dict[str, Any], subscription_row)
        subscription_row[
            "composite_key"
        ] = f"subscription_expired_{get_iso_time_string()}"
        self._data_handle.write(subscription_row)

    def handle_subscription_change(
        self,
        subscription_id: str,
        new_tier: SubscriptionType,
        new_period: SubscriptionPeriod,
        new_amount: int,
    ):
        # If previous period was monthly and switched to annual, update expiry date
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        # if subscription_row["period"] == SubscriptionPeriod.MONTHLY and new_period == SubscriptionPeriod.YEARLY:
        #     new_expiry_date = get_datetime_from_iso_string(subscription_row["expiry_date"]) + timedelta(days=365)
        self._data_handle.update(
            {"name": "id", "value": subscription_row["id"]},
            {"name": "composite_key", "value": _SUBSCRIPTION_KEY},
            {"tier": new_tier, "period": new_period, "amount": new_amount},
        )


def _compute_expiry_date_string(start_epoch: int, duration: SubscriptionPeriod):
    beginning_of_today = now().replace(hour=0, minute=0, second=0, microsecond=0)
    if duration == "monthly":
        expiry_datetime = beginning_of_today + relativedelta(months=1, days=1)
    elif duration == "annual":
        expiry_datetime = beginning_of_today + relativedelta(years=1, days=1)
    else:
        raise RuntimeError("Unrecognized subscription time period")
    return get_iso_time_string(expiry_datetime)


class SubscriptionProperties(TypedDict):
    monthly_post_limit: Optional[int]
    reddit_account_connection_limit: Optional[int]
    content_manager_access: bool
    team_member_count: Optional[int]


_SUBSCRIPTION_PROPERTIES: dict[SubscriptionType, SubscriptionProperties] = {
    PersonalSubscriptionTypes.NONE: {
        "monthly_post_limit": _FREE_PERSONAL_POST_COUNT,
        "reddit_account_connection_limit": 1,
        "content_manager_access": False,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.BASIC: {
        "monthly_post_limit": 120,
        "reddit_account_connection_limit": 3,
        "content_manager_access": False,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.PREMIUM: {
        "monthly_post_limit": 150,
        "reddit_account_connection_limit": 3,
        "content_manager_access": True,
        "team_member_count": None,
    },
    PersonalSubscriptionTypes.UNLIMITED: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": None,
        "content_manager_access": True,
        "team_member_count": None,
    },
    TeamSubscriptionTypes.NONE: {
        "monthly_post_limit": 0,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
    },
    TeamSubscriptionTypes.SMALL_BUSINESS: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
    },
    TeamSubscriptionTypes.ENTERPRISE: {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": None,
        "content_manager_access": True,
        "team_member_count": 100,
    },
}
