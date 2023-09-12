from enum import StrEnum, auto
import logging
from typing import Literal, TypedDict, cast

from shared.config import PaymentPeriod as SubscriptionPeriod, SubscriptionTypeLiteral
from shared.dynamo import DynamoAdapter, QueryArgsBuilder
from shared.subscription import SubscriptionManager
from shared.util import get_iso_time_string

_MAX_FEEDBACK_LENGTH = 4096
_PARTITION_KEY_NAME = "id"
_SORT_KEY_NAME = "sk"

EntityType = Literal["personal", "team"]


class ChurnCode(StrEnum):
    NO_LONGER_NEEDED = auto()
    MISSING_FEATURES = auto()
    DIFFICULT_TO_USE = auto()
    TOO_EXPENSIVE = auto()
    RELIABILITY_ISSUES = auto()
    SUPPORT_ISSUES = auto()
    SWITCHED_TO_COMPETITOR = auto()
    OTHER = auto()


class _SubscriptionData(TypedDict):
    start_date: str
    end_date: str
    plan: SubscriptionTypeLiteral
    period: SubscriptionPeriod
    pricing_tier: str | None


class _ChurnRecord(TypedDict):
    id: str
    sk: str
    entity_type: EntityType
    code: ChurnCode
    timestamp: str
    feedback: str  # Limit to 2048 chars
    subscription_info: _SubscriptionData
    # total_lifetime_value: int | Decimal
    nullified: bool
    version: Literal["v1"]


logger = logging.getLogger(__name__)


class ChurnTracker:
    def __init__(
        self,
        churn_table_adapter: DynamoAdapter,
        subscription_manager: SubscriptionManager,
    ):
        self._churn_table_adapter = churn_table_adapter
        self._subscription_manager = subscription_manager

    def record_churn_record(
        self,
        entity_id: str,
        entity_type: EntityType,
        churn_code: ChurnCode,
        feedback: str,
    ):
        current_datetime = get_iso_time_string()
        subscription = self._subscription_manager.get_subscription(entity_id)

        if not subscription:
            logger.error(
                "Attempted to write a churn record for a subscription that doesn't exist; entity_id: %s",
                entity_id,
            )
            return

        churn_record: _ChurnRecord = {
            _PARTITION_KEY_NAME: entity_id,
            _SORT_KEY_NAME: f"subscription_{subscription.id}_{current_datetime}",
            "entity_type": entity_type,
            "code": churn_code,
            "timestamp": current_datetime,
            "feedback": feedback[:_MAX_FEEDBACK_LENGTH],
            "nullified": False,
            "subscription_info": {
                "start_date": subscription.start_date,
                "end_date": subscription.billing_date,
                "plan": subscription.plan,
                "period": subscription.period,
                "pricing_tier": subscription.pricing_tier,
            },
            "version": "v1",
        }
        self._churn_table_adapter.write(churn_record)

    def nullify_churn_record(self, entity_id: str):
        current_subscription = self._subscription_manager.get_subscription(entity_id)
        if not current_subscription:
            return
        record = self._get_latest_subscription_churn_record(
            entity_id, current_subscription.id
        )
        if record:
            self._churn_table_adapter.update(
                {"name": _PARTITION_KEY_NAME, "value": entity_id},
                {"name": _SORT_KEY_NAME, "value": record[_SORT_KEY_NAME]},
                {"nullified": True},
            )

    def _get_latest_subscription_churn_record(
        self, entity_id: str, subscription_id: str
    ):
        results = self._churn_table_adapter.query(
            QueryArgsBuilder(
                {"name": _PARTITION_KEY_NAME, "value": entity_id},
                ascending=False,
                limit=1,
            ).begins_with(_SORT_KEY_NAME, f"subscription_{subscription_id}_")
        )
        results = cast(list[_ChurnRecord], results["Items"])
        if len(results) > 0:
            return results[0]
        return None
