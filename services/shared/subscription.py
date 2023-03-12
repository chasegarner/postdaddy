from datetime import datetime, timezone
from typing import Any, Literal, Optional, TypedDict, cast

from dateutil.relativedelta import relativedelta

from shared.config import (
    PaymentPeriod as SubscriptionPeriod,
    PersonalSubscriptionTypeLiteral as PersonalSubscriptionTypes,
    SubscriptionTypeLiteral,
    TeamSubscriptionTypeLiteral as TeamSubscriptionTypes,
)
from shared.dynamo import DynamoAdapter
from shared.error import InvalidInputError, PreconditionError
from shared.util import (
    get_datetime_from_epoch,
    get_datetime_from_iso_string,
    get_iso_time_string,
    get_iso_time_string_from_epoch,
)

SubscriptionPlan = SubscriptionTypeLiteral | Literal["none-personal", "none-team"]


_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_SUBSCRIPTION_KEY = "subscription"
_FREE_PERSONAL_POST_COUNT = 5


class BasicCardPaymentInfo(TypedDict):
    brand: str
    country: str
    last4: str
    wallet_type: Optional[str]
    expiry_month: int
    expiry_year: int


class UserVisibleCardInfo(TypedDict):
    brand: str
    last_4: str
    exp_month: int
    exp_year: int


class _SubscriptionTermsBase(TypedDict, total=False):
    pricing_tier: str


class SubscriptionTerms(_SubscriptionTermsBase):
    plan: SubscriptionPlan
    period: SubscriptionPeriod


class _PendingUpdateCancellation(TypedDict):
    type: Literal["cancel"]


class _PendingUpdateDowngrade(TypedDict):
    type: Literal["downgrade"]
    new_plan: SubscriptionPlan
    new_period: SubscriptionPeriod


PendingUpdate = _PendingUpdateCancellation | _PendingUpdateDowngrade


class _SubscriptionRow(TypedDict):
    id: str
    sk: Literal["subscription"]
    stripe_id: str
    owner: str
    next_billing_date: str
    expiry_date: str
    plan: SubscriptionPlan
    period: SubscriptionPeriod
    card_info: Optional[BasicCardPaymentInfo]
    pricing_tier: Optional[str]
    pending_updates: Optional[PendingUpdate]


class Subscription:
    def __init__(
        self,
        *,
        principal_id: str,
        plan: SubscriptionPlan,
        next_billing_date: str,
        expiry_date: str,
        personal: bool,
        period: SubscriptionPeriod,
        pricing_tier: Optional[str],
        next_update: Optional[SubscriptionTerms],
    ):
        self._owner = principal_id
        self._plan: SubscriptionPlan = plan
        self._next_billing_date = next_billing_date
        self._expiry_date = expiry_date
        self._personal = personal
        self._period: SubscriptionPeriod = period
        self._pricing_tier = pricing_tier
        self._next_update = next_update

    @property
    def plan(self):
        return self._plan

    @property
    def next(self):
        return self._next_update

    @property
    def pricing_tier(self):
        return self._pricing_tier

    @property
    def reddit_account_connection_limit(self):
        return _SUBSCRIPTION_PROPERTIES[self._plan]["reddit_account_connection_limit"]

    @property
    def storage_limit(self):
        return _SUBSCRIPTION_PROPERTIES[self._plan]["storage_bytes"]

    @property
    def billing_date(self):
        return self._next_billing_date

    @property
    def expiry_date(self):
        return self._expiry_date

    @property
    def period(self):
        return self._period

    # @property
    # def properties(self):
    #     return _SUBSCRIPTION_PROPERTIES[self._plan]

    def is_personal(self):
        return self._personal

    def is_canceled(self):
        return (
            self._plan not in {"none-personal", "none-team"}
            and self._next_update is None
        )

    def is_active(self):
        return True  # This is temporary for limit testing.
        if self._plan not in [
            PersonalSubscriptionTypes.NONE,
            TeamSubscriptionTypes.NONE,
        ]:
            expiry_time = get_datetime_from_iso_string(self._expiry_date)
            return expiry_time < datetime.utcnow().replace(tzinfo=timezone.utc)
        return False

    def is_free_subscription(self):
        return self.plan.startswith("none-")

    def get_post_limit(self):
        if not self.is_active():
            return _FREE_PERSONAL_POST_COUNT if self.is_personal() else 0
        return _SUBSCRIPTION_PROPERTIES[self._plan]["monthly_post_limit"]

    def has_content_manager_access(self):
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
        plan: SubscriptionPlan,
        period: SubscriptionPeriod,
        period_end_date: int,
        pricing_tier: Optional[str],
    ):
        if plan.startswith("none-"):
            return self._delete_subscription(principal_id)
        return self._write_subscription(
            principal_id,
            stripe_subscription_id,
            plan,
            period,
            period_end_date,
            pricing_tier,
        )

    def _write_subscription(
        self,
        principal_id: str,
        stripe_subscription_id: str,
        plan: SubscriptionPlan,
        period: SubscriptionPeriod,
        period_end_date: int,
        pricing_tier: Optional[str],
    ):
        next_billing_date, expiry_date = _compute_expiry_date_string(
            period_end_date, period
        )
        subscription_row: _SubscriptionRow = {
            _PARTITION_KEY_NAME: principal_id,
            _SORT_KEY_NAME: _SUBSCRIPTION_KEY,
            "next_billing_date": next_billing_date,
            "expiry_date": expiry_date,
            "plan": plan,
            "stripe_id": stripe_subscription_id,
            "period": period,
            "owner": principal_id,
            "card_info": None,
            "pricing_tier": pricing_tier,
            "pending_updates": None,
        }
        self._data_handle.write(subscription_row)

    def _delete_subscription(self, principal_id: str):
        self._data_handle.delete(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
        )

    def update_subscription_end_date(
        self,
        stripe_subscription_id: str,
        period_end_date: int,
    ):
        existing_subscription = self._get_subscription_row_from_stripe_id(
            stripe_subscription_id
        )
        next_billing_date, expiry_date = _compute_expiry_date_string(
            period_end_date, existing_subscription["period"]
        )
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": existing_subscription[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": existing_subscription[_SORT_KEY_NAME]},
            {
                "next_billing_date": next_billing_date,
                "expiry_date": expiry_date,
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
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"card_info": card_info},
        )

    def get_subscription(self, principal_id: str):
        is_team = principal_id.startswith("t")
        subscription_row = self._get_subscription_row(principal_id)
        if not subscription_row:
            return None

        next_sub = _compute_next_from_pending_update(subscription_row)

        return Subscription(
            principal_id=principal_id,
            plan=subscription_row["plan"],
            next_billing_date=subscription_row["next_billing_date"],
            expiry_date=subscription_row["expiry_date"],
            personal=not is_team,
            period=subscription_row["period"],
            pricing_tier=subscription_row["pricing_tier"],
            next_update=next_sub,
        )

    def get_subscription_or_default(self, principal_id: str):
        is_team = principal_id.startswith("t")
        subscription_row = self._get_subscription_row(principal_id)
        if not subscription_row:
            return Subscription(
                principal_id=principal_id,
                plan="none-team" if is_team else "none-personal",
                next_billing_date="",
                expiry_date="",
                personal=not is_team,
                period="monthly",
                pricing_tier=None,
                next_update=None,
            )

        next_sub = _compute_next_from_pending_update(subscription_row)

        return Subscription(
            principal_id=principal_id,
            plan=subscription_row["plan"],
            next_billing_date=subscription_row["next_billing_date"],
            expiry_date=subscription_row["expiry_date"],
            personal=not is_team,
            period=subscription_row["period"],
            pricing_tier=subscription_row["pricing_tier"],
            next_update=next_sub,
        )

    def _get_subscription_row(self, principal_id: str):
        subscription_row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
        )
        return cast(Optional[_SubscriptionRow], subscription_row)

    def get_stripe_subscription_id(self, principal_id: str):
        row = self._get_subscription_row(principal_id)
        if not row:
            return None
        return row["stripe_id"]

    def get_subscription_card_info(
        self, principal_id: str
    ) -> Optional[UserVisibleCardInfo]:
        row = self._get_subscription_row(principal_id)
        if not row or not row["card_info"]:
            return None
        card: UserVisibleCardInfo = {
            "brand": row["card_info"]["brand"],
            "last_4": row["card_info"]["last4"],
            "exp_month": row["card_info"]["expiry_month"],
            "exp_year": row["card_info"]["expiry_year"],
        }
        return card

    def change_subscription_immediately(
        self,
        principal_id: str,
        new_plan: SubscriptionPlan,
        new_period: SubscriptionPeriod,
        new_end_date: int,
        amount: int,
        currency: str,
    ):
        existing_subscription = self._get_subscription_row(principal_id)

        if not existing_subscription:
            raise PreconditionError(
                "No subscription found for principal %s", principal_id
            )

        updates: dict[str, Any] = {
            "plan": new_plan,
            "period": new_period,
            "amount": {
                "value": amount,
                "currency": currency,
            },
            "pending_updates": None,
        }

        next_billing_date, expiry_date = _compute_expiry_date_string(
            new_end_date, new_period
        )

        if existing_subscription["period"] != new_period:
            updates["next_billing_date"] = next_billing_date
            updates["expiry_date"] = expiry_date
        self._data_handle.update(
            {"name": _PARTITION_KEY_NAME, "value": principal_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            updates,
        )

    def cancel_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        cancellation_action: _PendingUpdateCancellation = {
            "type": "cancel",
        }
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"pending_updates": cancellation_action},
        )

    def restore_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"pending_updates": None},
        )

    def prepare_subscription_downgrade(
        self,
        subscription_id: str,
        new_plan: SubscriptionPlan,
        new_period: SubscriptionPeriod,
    ):
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        downgrade_action: _PendingUpdateDowngrade = {
            "type": "downgrade",
            "new_plan": new_plan,
            "new_period": new_period,
        }
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"pending_updates": downgrade_action},
        )

    def get_pending_subscription_updates(
        self, subscription_id: str
    ) -> Optional[PendingUpdate]:
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        return subscription_row["pending_updates"]

    def _get_subscription_row_from_stripe_id(self, subscription_id: str):
        subscription_row = self._data_handle.read_from_index(
            index_name="ByStripeId",
            partition_key={"name": "stripe_id", "value": subscription_id},
            sort_key={"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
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
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
        )
        subscription_row = cast(dict[str, Any], subscription_row)
        subscription_row[
            _SORT_KEY_NAME
        ] = f"subscription_expired_{get_iso_time_string()}"
        self._data_handle.write(subscription_row)

    def handle_subscription_change(
        self,
        subscription_id: str,
        new_plan: SubscriptionPlan,
        new_period: SubscriptionPeriod,
        new_amount: int,
    ):
        # If previous period was monthly and switched to annual, update expiry date
        subscription_row = self._get_subscription_row_from_stripe_id(subscription_id)
        # if subscription_row["period"] == SubscriptionPeriod.MONTHLY and new_period == SubscriptionPeriod.YEARLY:
        #     new_expiry_date = get_datetime_from_iso_string(subscription_row["expiry_date"]) + timedelta(days=365)
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"plan": new_plan, "period": new_period, "amount": new_amount},
        )


def _compute_expiry_date_string(end_epoch: int, period: SubscriptionPeriod):
    end_period = get_datetime_from_epoch(end_epoch)
    if period == "monthly":
        expiry_datetime = end_period + relativedelta(days=2)
    elif period == "annual":
        expiry_datetime = end_period + relativedelta(days=5)
    else:
        raise RuntimeError("Unrecognized subscription time period")
    return get_iso_time_string_from_epoch(end_epoch), get_iso_time_string(
        expiry_datetime
    )


def _compute_next_from_pending_update(
    subscription: _SubscriptionRow,
) -> Optional[SubscriptionTerms]:
    update = subscription["pending_updates"]
    if update is None:
        terms: SubscriptionTerms = {
            "plan": subscription["plan"],
            "period": subscription["period"],
        }
        if subscription["pricing_tier"] is not None:
            terms["pricing_tier"] = subscription["pricing_tier"]
        return terms
    if update["type"] == "downgrade":
        terms: SubscriptionTerms = {
            "plan": update["new_plan"],
            "period": update["new_period"],
        }
        if subscription["pricing_tier"] is not None:
            terms["pricing_tier"] = subscription["pricing_tier"]
        return terms
    return None


class SubscriptionProperties(TypedDict):
    monthly_post_limit: Optional[int]
    reddit_account_connection_limit: Optional[int]
    content_manager_access: bool
    team_member_count: Optional[int]
    storage_bytes: Optional[int]


_SUBSCRIPTION_PROPERTIES: dict[SubscriptionPlan, SubscriptionProperties] = {
    "none-personal": {
        "monthly_post_limit": _FREE_PERSONAL_POST_COUNT,
        "reddit_account_connection_limit": 1,
        "content_manager_access": False,
        "team_member_count": None,
        "storage_bytes": 500_000_000,
    },
    "personal": {
        "monthly_post_limit": 120,
        "reddit_account_connection_limit": 3,
        "content_manager_access": False,
        "team_member_count": None,
        "storage_bytes": 10_000_000_000,
    },
    "premium": {
        "monthly_post_limit": 150,
        "reddit_account_connection_limit": 3,
        "content_manager_access": True,
        "team_member_count": None,
        "storage_bytes": 25_000_000_000,
    },
    "none-team": {
        "monthly_post_limit": 0,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
        "storage_bytes": 0,
    },
    "small_business": {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": 15,
        "content_manager_access": True,
        "team_member_count": 5,
        "storage_bytes": 100_000_000_000,
    },
    "enterprise": {
        "monthly_post_limit": None,
        "reddit_account_connection_limit": None,
        "content_manager_access": True,
        "team_member_count": 100,
        "storage_bytes": 500_000_000_000,
    },
}
