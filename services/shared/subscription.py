from dataclasses import dataclass
from typing import Any, Literal, NotRequired, TypedDict, cast

from dateutil.relativedelta import relativedelta

from shared.config import (
    AppConfigGetter,
    PaymentPeriod as SubscriptionPeriod,
    SubscriptionTypeLiteral,
)
from shared.dynamo import DynamoAdapter
from shared.error import InvalidInputError, PreconditionError
from shared.util import get_datetime_from_iso_string, get_iso_time_string

_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"
_SUBSCRIPTION_KEY = "subscription"
_COMPLIMENTARY_SUBSCRIPTION_KEY = "comp"


class BasicCardPaymentInfo(TypedDict):
    brand: str
    last4: str
    update_payment_method_url: str


class UserVisibleCardInfo(TypedDict):
    brand: str
    last_4: str
    update_url: str
    # exp_month: int
    # exp_year: int


class _TermsBase(TypedDict, total=False):
    downgrade: bool


class _PlanTerms(_TermsBase):
    value: SubscriptionTypeLiteral


class _PeriodTerms(_TermsBase):
    value: SubscriptionPeriod


class SubscriptionTerms(TypedDict):
    plan: _PlanTerms
    period: _PeriodTerms
    pricing_tier: NotRequired[str]


class _PendingUpdateCancellation(TypedDict):
    type: Literal["cancel"]


class _PendingUpdateDowngrade(TypedDict):
    type: Literal["downgrade"]
    new_plan: SubscriptionTypeLiteral
    new_period: SubscriptionPeriod
    plan_downgrade: bool
    period_downgrade: bool
    pricing_tier: str | None


PendingUpdate = _PendingUpdateCancellation | _PendingUpdateDowngrade


class RawSubscriptionRow(TypedDict):
    id: str
    sk: Literal["subscription"]
    type_id: str
    product_id: str
    variant_id: str
    owner: str
    next_billing_date: str
    expiry_date: str
    plan: SubscriptionTypeLiteral
    period: SubscriptionPeriod
    card_info: BasicCardPaymentInfo | None
    # pricing_tier: str | None
    pending_updates: PendingUpdate | None
    start_date: str
    comp: bool
    external_status: Literal[
        "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
    ]


class RawComplimentarySubscriptionRow(TypedDict):
    id: str
    sk: Literal["comp"]
    plan: SubscriptionTypeLiteral
    period: SubscriptionPeriod


@dataclass(frozen=True)
class Subscription:
    owner: str
    id: str
    plan: SubscriptionTypeLiteral
    start_date: str
    billing_date: str
    expiry_date: str
    _personal: bool
    period: SubscriptionPeriod
    pricing_tier: str | None
    next: SubscriptionTerms | None
    comp: bool

    def is_personal(self):
        return self._personal

    def is_canceled(self):
        return self.next is None


class SubscriptionManager:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        app_config_getter: AppConfigGetter,
    ):
        self._data_handle = table_adapter
        self._app_config_getter = app_config_getter

    def write_subscription(
        self,
        *,
        entity_id: str,
        subscription_id: str,
        product_id: str,
        variant_id: str,
        plan: SubscriptionTypeLiteral,
        period: SubscriptionPeriod,
        start_date: str,
        period_end_date: str,
        external_status: Literal[
            "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
        ],
        comp: bool,
    ):
        return self._write_subscription(
            entity_id,
            subscription_id,
            product_id,
            variant_id,
            plan,
            period,
            start_date,
            period_end_date,
            external_status,
            comp,
        )

    def _write_subscription(
        self,
        entity_id: str,
        subscription_id: str,
        product_id: str,
        variant_id: str,
        plan: SubscriptionTypeLiteral,
        period: SubscriptionPeriod,
        start_date: str,
        period_end_date: str,
        external_status: Literal[
            "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
        ],
        comp: bool,
    ):
        next_billing_date, expiry_date = _compute_expiry_date_string(
            period_end_date, period
        )
        subscription_row: RawSubscriptionRow = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: _SUBSCRIPTION_KEY,
            "next_billing_date": next_billing_date,
            "expiry_date": expiry_date,
            "plan": plan,
            "type_id": subscription_id,
            "product_id": product_id,
            "variant_id": variant_id,
            "period": period,
            "owner": entity_id,
            "card_info": None,
            # "pricing_tier": pricing_tier,
            "pending_updates": None,
            "start_date": start_date,
            # Complimentary subscriptions can't be their own pricing tier since pricing tiers allow jumping between
            # subscription types.
            "comp": comp,
            "external_status": external_status,
        }

        self._data_handle.write(subscription_row)

    def update_subscription_end_date(
        self,
        subscription_id: str,
        period_end_date: str,
    ):
        existing_subscription = self._get_subscription_row_from_subscription_id(
            subscription_id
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
        update_payment_method_url: str,
    ):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        card_info: BasicCardPaymentInfo = {
            "brand": brand,
            "last4": last4,
            # "expiry_month": expiry_month,
            # "expiry_year": expiry_year,
            # "country": country,
            # "wallet_type": wallet_type,
            "update_payment_method_url": update_payment_method_url,
        }
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"card_info": card_info},
        )

    def get_subscription(self, entity_id: str):
        is_team = entity_id.startswith("t")
        subscription_row = self._get_subscription_row(entity_id)
        if not subscription_row:
            return None

        pricing_tier = self._app_config_getter()["variant_id_to_pricing_tier"][
            subscription_row["variant_id"]
        ]

        next_sub = _compute_next_from_pending_update(subscription_row, pricing_tier)

        return Subscription(
            owner=entity_id,
            id=subscription_row["type_id"],
            plan=subscription_row["plan"],
            start_date=subscription_row["start_date"],
            billing_date=subscription_row["next_billing_date"],
            expiry_date=subscription_row["expiry_date"],
            _personal=not is_team,
            period=subscription_row["period"],
            next=next_sub,
            pricing_tier=pricing_tier,
            comp=subscription_row["comp"],
        )

    def _get_subscription_row(self, entity_id: str):
        subscription_row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
        )
        return cast(RawSubscriptionRow | None, subscription_row)

    def get_limits(
        self,
        subscription: Subscription | None,
        email_verified: bool,
    ):
        limits_config = self._app_config_getter()["limits"]
        if not subscription:
            if email_verified:
                return limits_config["personal"]["trial"]
            return limits_config["personal"]["unverified_trial"]
        if not subscription.is_personal():
            return limits_config["business"][subscription.plan]
        return limits_config["personal"][subscription.plan]

    def get_subscription_id(self, entity_id: str):
        row = self._get_subscription_row(entity_id)
        if not row:
            return None
        return row["type_id"]

    def get_subscription_card_info(self, entity_id: str) -> UserVisibleCardInfo | None:
        row = self._get_subscription_row(entity_id)
        if not row or not row["card_info"]:
            return None
        card: UserVisibleCardInfo = {
            "brand": row["card_info"]["brand"],
            "last_4": row["card_info"]["last4"],
            # "exp_month": row["card_info"]["expiry_month"],
            # "exp_year": row["card_info"]["expiry_year"],
            "update_url": row["card_info"]["update_payment_method_url"],
        }
        return card

    def change_subscription_immediately(
        self,
        entity_id: str,
        new_plan: SubscriptionTypeLiteral,
        new_period: SubscriptionPeriod,
        new_end_date: str,
        amount: int,
        currency: str,
    ):
        existing_subscription = self._get_subscription_row(entity_id)

        if not existing_subscription:
            raise PreconditionError("No subscription found for entity %s", entity_id)

        updates: dict[str, Any] = {
            "plan": new_plan,
            "period": new_period,
            "amount": {
                "value": amount,
                "currency": currency,
            },
            "pending_updates": None,
            "comp": False,
        }

        next_billing_date, expiry_date = _compute_expiry_date_string(
            new_end_date, new_period
        )

        if existing_subscription["period"] != new_period:
            updates["next_billing_date"] = next_billing_date
            updates["expiry_date"] = expiry_date
        self._data_handle.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            updates,
        )

    def cancel_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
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
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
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
        new_plan: SubscriptionTypeLiteral,
        new_period: SubscriptionPeriod,
        new_pricing_tier: str | None,
        *,
        plan_downgrade: bool,
        period_downgrade: bool,
    ):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        downgrade_action: _PendingUpdateDowngrade = {
            "type": "downgrade",
            "new_plan": new_plan,
            "new_period": new_period,
            "plan_downgrade": plan_downgrade,
            "period_downgrade": period_downgrade,
            "pricing_tier": new_pricing_tier,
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
    ) -> PendingUpdate | None:
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        return subscription_row["pending_updates"]

    def _get_subscription_row_from_subscription_id(self, subscription_id: str):
        subscription_row = self._data_handle.read_from_index(
            index_name="ByTypeId",
            partition_key={"name": "type_id", "value": subscription_id},
            sort_key={"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            type_=RawSubscriptionRow,
        )
        if not subscription_row:
            raise InvalidInputError(
                f'Could not find a subscription row for subscription id: "{subscription_id}"'
            )
        return subscription_row

    def delete_subscription(self, subscription_id: str):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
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
        # TODO: Move customer to NONE marketing tier via SUBSCRIPTION_DELETED event

    def get_complimentary_subscription_offer(self, entity_id: str):
        subscription_row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _COMPLIMENTARY_SUBSCRIPTION_KEY},
        )
        return cast(RawComplimentarySubscriptionRow | None, subscription_row)

    def write_complimentary_subscription_offer(
        self,
        entity_id: str,
        plan: SubscriptionTypeLiteral,
        period: SubscriptionPeriod,
    ):
        comp_row: RawComplimentarySubscriptionRow = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: _COMPLIMENTARY_SUBSCRIPTION_KEY,
            "plan": plan,
            "period": period,
        }
        self._data_handle.write(comp_row)

    def revoke_complimentary_subscription_offer(self, entity_id: str):
        self._data_handle.delete(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _COMPLIMENTARY_SUBSCRIPTION_KEY},
        )


def _compute_expiry_date_string(end_date: str, period: SubscriptionPeriod):
    end_period = get_datetime_from_iso_string(end_date)
    if period == "monthly":
        expiry_datetime = end_period + relativedelta(days=2)
    elif period == "annual":
        expiry_datetime = end_period + relativedelta(days=5)
    else:
        raise RuntimeError("Unrecognized subscription time period")
    return end_date, get_iso_time_string(expiry_datetime)


def _compute_next_from_pending_update(
    subscription: RawSubscriptionRow,
    pricing_tier: str | None,
) -> SubscriptionTerms | None:
    update = subscription["pending_updates"]
    if update is None:
        terms: SubscriptionTerms = {
            "plan": {"value": subscription["plan"]},
            "period": {"value": subscription["period"]},
        }
        if pricing_tier is not None:
            terms["pricing_tier"] = pricing_tier
        return terms
    if update["type"] == "downgrade":
        terms: SubscriptionTerms = {
            "plan": {
                "value": update["new_plan"],
                "downgrade": update["plan_downgrade"],
            },
            "period": {
                "value": update["new_period"],
                "downgrade": update["period_downgrade"],
            },
        }
        if pricing_tier is not None:
            terms["pricing_tier"] = pricing_tier
        return terms
    return None
