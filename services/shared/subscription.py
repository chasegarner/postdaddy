from dataclasses import dataclass
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from dateutil.relativedelta import relativedelta

from shared.aws.dynamo import DynamoAdapter
from shared.config import (
    AppConfigGetter,
    PaymentPeriod as SubscriptionPeriod,
    SubscriptionTypeLiteral,
)
from shared.date import get_datetime_from_iso_string, get_iso_time_string
from shared.error import InvalidInputError, PreconditionError

_PARTITION_KEY_NAME: Final = "id"
_SORT_KEY_NAME: Final = "sk"
_SUBSCRIPTION_KEY: Final = "subscription"
_COMPLIMENTARY_SUBSCRIPTION_KEY: Final = "comp"


class BasicCardPaymentInfo(TypedDict):
    brand: ReadOnly[str]
    last4: ReadOnly[str]


class UserVisibleCardInfo(TypedDict):
    brand: ReadOnly[str]
    last_4: ReadOnly[str]


class _TermsBase(TypedDict, total=False):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    downgrade: bool


class _PlanTerms(_TermsBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    value: SubscriptionTypeLiteral


class _PeriodTerms(_TermsBase):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    value: SubscriptionPeriod


class SubscriptionTerms(TypedDict):
    # Whitelisted because OpenAPI can't handle "ReadOnly"
    plan: _PlanTerms
    period: _PeriodTerms
    pricing_tier: NotRequired[str]  # Whitelisted


class _StagedDowngrade(TypedDict):
    type: ReadOnly[Literal["downgrade"]]
    new_plan: ReadOnly[SubscriptionTypeLiteral]
    new_period: ReadOnly[SubscriptionPeriod]
    plan_downgrade: ReadOnly[bool]
    period_downgrade: ReadOnly[bool]
    variant_id: ReadOnly[str]
    event_lookup_key: ReadOnly[str]


ExternalSubscriptionStatus = Literal[
    "on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"
]


class RawSubscriptionRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[Literal["subscription"]]
    type_id: ReadOnly[str]
    variant_id: ReadOnly[str]
    owner: ReadOnly[str]
    next_billing_date: ReadOnly[str]
    expiry_date: ReadOnly[str]
    plan: ReadOnly[SubscriptionTypeLiteral]
    period: ReadOnly[SubscriptionPeriod]
    card_info: ReadOnly[BasicCardPaymentInfo]
    pending_downgrade: ReadOnly[_StagedDowngrade | None]
    start_date: ReadOnly[str]
    comp: ReadOnly[bool]
    external_status: ReadOnly[ExternalSubscriptionStatus]


class RawComplimentarySubscriptionRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[Literal["comp"]]
    plan: ReadOnly[SubscriptionTypeLiteral]
    period: ReadOnly[SubscriptionPeriod]


class RawSubscriptionTierLockRow(TypedDict):
    id: ReadOnly[str]
    sk: ReadOnly[Literal["tier_lock"]]
    tier: ReadOnly[str]


@dataclass(frozen=True)
class Subscription:
    owner: str
    id: str
    variant_id: str
    plan: SubscriptionTypeLiteral
    start_date: str
    billing_date: str
    expiry_date: str
    _personal: bool
    period: SubscriptionPeriod
    pricing_tier: str | None
    staged_downgrade: bool
    next: SubscriptionTerms | None
    comp: bool
    _external_status: ExternalSubscriptionStatus
    downgrade_event_lookup_key: str | None
    status: ExternalSubscriptionStatus

    def is_personal(self):
        return self._personal

    def is_canceled(self):
        return self._external_status == "cancelled"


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
        variant_id: str,
        plan: SubscriptionTypeLiteral,
        period: SubscriptionPeriod,
        start_date: str,
        period_end_date: str,
        external_status: ExternalSubscriptionStatus,
        comp: bool,
        card_brand: str,
        card_last4: str,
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
            "variant_id": variant_id,
            "period": period,
            "owner": entity_id,
            "card_info": {"brand": card_brand, "last4": card_last4},
            "pending_downgrade": None,
            "start_date": start_date,
            # Complimentary subscriptions can't be their own pricing tier since pricing tiers allow jumping between
            # subscription types.
            "comp": comp,
            "external_status": external_status,
        }

        self._data_handle.write(subscription_row)

    def update_subscription_data(
        self,
        subscription_id: str,
        *,
        card_brand: str,
        card_last4: str,
        external_status: ExternalSubscriptionStatus,
        period_end_date: str,
    ):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        card_info: BasicCardPaymentInfo = {
            "brand": card_brand,
            "last4": card_last4,
        }

        next_billing_date, expiry_date = _compute_expiry_date_string(
            period_end_date, subscription_row["period"]
        )

        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {
                "card_info": card_info,
                "external_status": external_status,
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
    ):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        card_info: BasicCardPaymentInfo = {
            "brand": brand,
            "last4": last4,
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

        pricing_tier = self._get_pricing_tier_for_variant_id(
            subscription_row["variant_id"]
        )

        next_sub = self._compute_next_from_pending_update(
            subscription_row, pricing_tier
        )

        return Subscription(
            owner=entity_id,
            id=subscription_row["type_id"],
            variant_id=subscription_row["variant_id"],
            plan=subscription_row["plan"],
            start_date=subscription_row["start_date"],
            billing_date=subscription_row["next_billing_date"],
            expiry_date=subscription_row["expiry_date"],
            _personal=not is_team,
            period=subscription_row["period"],
            staged_downgrade=subscription_row["pending_downgrade"] is not None,
            next=next_sub,
            pricing_tier=pricing_tier,
            comp=subscription_row["comp"],
            _external_status=subscription_row["external_status"],
            downgrade_event_lookup_key=(
                subscription_row["pending_downgrade"]["event_lookup_key"]
                if subscription_row["pending_downgrade"] is not None
                else None
            ),
            status=subscription_row["external_status"],
        )

    def _get_pricing_tier_for_variant_id(self, variant_id: str):
        return self._app_config_getter()["variant_id_to_pricing_data"][variant_id][
            "pricing_tier"
        ]

    def _get_subscription_row(self, entity_id: str):
        subscription_row = self._data_handle.read(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
        )
        return cast(RawSubscriptionRow | None, subscription_row)

    def get_limits(
        self,
        subscription: Subscription | None,
        *,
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
        }
        return card

    def update_subscription_immediately(
        self,
        entity_id: str,
        new_plan: SubscriptionTypeLiteral,
        new_period: SubscriptionPeriod,
        new_variant_id: str,
    ):
        existing_subscription = self._get_subscription_row(entity_id)

        if not existing_subscription:
            error_message = "No subscription found for entity %s"
            raise PreconditionError(error_message, entity_id)

        updates: dict[str, Any] = {
            "plan": new_plan,
            "period": new_period,
            "pending_downgrade": None,
            "comp": False,
            "variant_id": new_variant_id,
        }

        self._data_handle.update(
            {"name": _PARTITION_KEY_NAME, "value": entity_id},
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            updates,
        )

    def prepare_subscription_downgrade(
        self,
        subscription_id: str,
        new_plan: SubscriptionTypeLiteral,
        new_period: SubscriptionPeriod,
        new_variant_id: str,
        event_lookup_key: str,
        *,
        plan_downgrade: bool,
        period_downgrade: bool,
    ):
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        downgrade_action: _StagedDowngrade = {
            "type": "downgrade",
            "new_plan": new_plan,
            "new_period": new_period,
            "plan_downgrade": plan_downgrade,
            "period_downgrade": period_downgrade,
            "variant_id": new_variant_id,
            "event_lookup_key": event_lookup_key,
        }
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": subscription_row[_PARTITION_KEY_NAME],
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"pending_downgrade": downgrade_action},
        )

    def clear_staged_downgrade(self, entity_id: str):
        self._data_handle.update(
            {
                "name": _PARTITION_KEY_NAME,
                "value": entity_id,
            },
            {"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            {"pending_downgrade": None},
        )

    def get_pending_subscription_updates(
        self, subscription_id: str
    ) -> _StagedDowngrade | None:
        subscription_row = self._get_subscription_row_from_subscription_id(
            subscription_id
        )
        return subscription_row["pending_downgrade"]

    def _get_subscription_row_from_subscription_id(self, subscription_id: str):
        subscription_row = self._data_handle.read_from_index(
            index_name="ByTypeId",
            partition_key={"name": "type_id", "value": subscription_id},
            sort_key={"name": _SORT_KEY_NAME, "value": _SUBSCRIPTION_KEY},
            type_=RawSubscriptionRow,
        )
        if not subscription_row:
            error_message = f'Could not find a subscription row for subscription id: "{subscription_id}"'
            raise InvalidInputError(error_message)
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
        subscription_row[_SORT_KEY_NAME] = (
            f"subscription_expired_{get_iso_time_string()}"
        )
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

    def get_subscription_tier_lock(self, entity_id: str):
        tier_lock_record = cast(
            RawSubscriptionTierLockRow | None,
            self._data_handle.read(
                {"name": "id", "value": entity_id}, {"name": "sk", "value": "tier_lock"}
            ),
        )
        if tier_lock_record:
            return tier_lock_record["tier"]
        return None

    def lock_user_to_subscription_tier(self, entity_id: str, tier: str):
        tier_lock_record: RawSubscriptionTierLockRow = {
            "id": entity_id,
            "sk": "tier_lock",
            "tier": tier,
        }
        self._data_handle.write(tier_lock_record)

    def revoke_subscription_tier_lock(self, entity_id: str):
        self._data_handle.delete(
            {"name": "id", "value": entity_id}, {"name": "sk", "value": "tier_lock"}
        )

    def _compute_next_from_pending_update(
        self,
        subscription: RawSubscriptionRow,
        existing_pricing_tier: str | None,
    ) -> SubscriptionTerms | None:
        if subscription["external_status"] == "cancelled":
            return None
        update = subscription["pending_downgrade"]
        if update is None:
            terms: SubscriptionTerms = {
                "plan": {"value": subscription["plan"]},
                "period": {"value": subscription["period"]},
            }
            if existing_pricing_tier is not None:
                terms["pricing_tier"] = existing_pricing_tier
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
            variant_id = update["variant_id"]
            downgrade_pricing_tier = self._get_pricing_tier_for_variant_id(variant_id)
            if downgrade_pricing_tier is not None:
                terms["pricing_tier"] = downgrade_pricing_tier
            return terms
        return None


def _compute_expiry_date_string(end_date: str, period: SubscriptionPeriod):
    end_period = get_datetime_from_iso_string(end_date)
    if period == "monthly":
        expiry_datetime = end_period + relativedelta(days=2)
    elif period == "annual":
        expiry_datetime = end_period + relativedelta(days=5)
    else:
        error_message = "Unrecognized subscription time period"
        raise RuntimeError(error_message)
    return end_date, get_iso_time_string(expiry_datetime)
